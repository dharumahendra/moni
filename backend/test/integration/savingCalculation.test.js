import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { todayInJakarta } from '../../src/validators/common.js';
import { healthyDb, testAuthConfig } from '../helpers.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);

// Domain, sumber kurs, dan mata uang unik untuk file ini: file integration lain berjalan
// paralel dan forecast.test.js memakai kurs AUD.
const TEST_DOMAIN = '@saving-integration.test';
const TEST_SOURCE = 'saving-integration-test';
const CURRENCY = 'SGD';
const originalFetch = global.fetch;

const shiftDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

describe('Alur goal → transaksi → kurs → saving calculation (FR-07) dengan PostgreSQL', { skip: !hasDatabase && 'DATABASE_URL tidak diset' }, () => {
  let prisma;
  const today = todayInJakarta();
  const appConfig = { env: 'test', auth: testAuthConfig, forecast: { serviceUrl: 'http://ml-service.test', historyDays: 180 } };
  const newApp = () => createApp({ db: healthyDb, prisma, config: appConfig });

  // User dihapus dulu (cascade ke goal → saving_calculations) karena FK rate_id bersifat Restrict.
  async function cleanup() {
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
    await prisma.exchangeRate.deleteMany({ where: { source: TEST_SOURCE } });
  }

  async function login(app, name) {
    const credentials = { email: `${name}${TEST_DOMAIN}`, password: 'rahasia123' };
    await request(app).post('/api/v1/auth/register').send({ name, ...credentials });
    const res = await request(app).post('/api/v1/auth/login').send(credentials);
    return `Bearer ${res.body.data.accessToken}`;
  }

  // ml-service palsu: rupiah diprediksi melemah ke 0.000079 SGD/IDR (≈ +1,27%).
  function mockForecast(predictedRate) {
    global.fetch = async (url, init) => {
      assert.equal(url, 'http://ml-service.test/forecast');
      const body = JSON.parse(init.body);
      return {
        ok: true,
        json: async () => ({
          model: body.model,
          predictions: Array.from({ length: body.horizon }, (_, i) => ({ date: shiftDays(today, i + 1), predicted_rate: predictedRate })),
          evaluation: { mape: 0.5, rmse: 0, test_size: 7 },
        }),
      };
    };
  }

  before(async () => {
    ({ prisma } = await import('../../src/prisma.js'));
    await cleanup();
    // 30 hari kurs SGD stabil: 1 IDR = 0.00008 SGD (Rp12.500/SGD).
    await prisma.exchangeRate.createMany({
      data: Array.from({ length: 30 }, (_, i) => ({
        baseCurrency: 'IDR',
        targetCurrency: CURRENCY,
        date: new Date(`${shiftDays(today, i - 29)}T00:00:00Z`),
        rate: '0.000080000000',
        source: TEST_SOURCE,
      })),
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  after(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  test('kurs melemah → AT_RISK, tersimpan satu baris per hari, lalu goal tercapai → ACHIEVED', async () => {
    const app = newApp();
    const auth = await login(app, 'dewi');
    const targetDate = shiftDays(today, 100);

    const goal = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', auth)
      .send({ targetCurrency: CURRENCY, targetDate, targetAmount: '10000' });
    const path = `/api/v1/goals/${goal.body.data.goal.id}/saving-calculation`;

    for (const trx of [
      { date: shiftDays(today, -2), amount: '30000000', type: 'INCOME' },
      { date: shiftDays(today, -1), amount: '10000000', type: 'EXPENSE' },
    ]) {
      assert.equal((await request(app).post('/api/v1/transactions').set('Authorization', auth).send(trx)).status, 201);
    }

    mockForecast(0.000079);
    const res = await request(app).get(path).set('Authorization', auth);

    assert.equal(res.status, 200);
    const calc = res.body.data.savingCalculation;
    // 10.000 / 0.000079 = 126.582.278,48... → dibulatkan ke atas.
    assert.equal(calc.requiredAmountIdr, '126582278.49');
    assert.equal(calc.collectedIdr, '20000000.00');
    assert.equal(calc.remainingIdr, '106582278.49');
    assert.equal(calc.daysRemaining, 100);
    assert.equal(calc.dailyTarget, '1065822.79');
    assert.equal(calc.status, 'AT_RISK');
    assert.deepEqual(calc.reasons, ['RATE_WEAKENING']);
    assert.equal(calc.rate.latestIdrPerUnit, '12500.00');
    assert.equal(calc.forecast.fallback, false);
    // Kapasitas: (30 jt − 10 jt) / 3 hari sejak transaksi pertama.
    assert.equal(calc.savingCapacityPerDay, '6666666.66');

    // Dihitung ulang di hari yang sama → tetap satu baris; kurs tersimpan presisi 12 desimal.
    await request(app).get(path).set('Authorization', auth);
    const rows = await prisma.savingCalculation.findMany({ where: { goalId: goal.body.data.goal.id }, include: { rate: true } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].predictedRate.toString(), '0.000079');
    assert.equal(rows[0].dailyTarget.toString(), '1065822.79');
    assert.equal(rows[0].status, 'AT_RISK');
    assert.equal(rows[0].rate.date.toISOString().slice(0, 10), today);

    // Pemasukan besar → dana cukup → goal otomatis ACHIEVED.
    await request(app).post('/api/v1/transactions').set('Authorization', auth).send({ date: today, amount: '200000000', type: 'INCOME' });
    const achieved = await request(app).get(path).set('Authorization', auth);
    assert.equal(achieved.body.data.savingCalculation.goalAchieved, true);
    assert.equal(achieved.body.data.savingCalculation.dailyTarget, '0.00');
    assert.equal((await prisma.goal.findUnique({ where: { id: goal.body.data.goal.id } })).status, 'ACHIEVED');
  });

  test('ml-service mati → fallback kurs terakhir, goal user lain 404', async () => {
    const app = newApp();
    const auth = await login(app, 'eko');
    const other = await login(app, 'fajar');

    const goal = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', auth)
      .send({ targetCurrency: CURRENCY, targetDate: shiftDays(today, 50), targetAmount: '1000' });
    const path = `/api/v1/goals/${goal.body.data.goal.id}/saving-calculation`;

    global.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    const originalWarn = console.warn;
    console.warn = () => {};
    let res;
    try {
      res = await request(app).get(path).set('Authorization', auth);
    } finally {
      console.warn = originalWarn;
    }

    assert.equal(res.status, 200);
    const calc = res.body.data.savingCalculation;
    assert.equal(calc.forecast.fallback, true);
    assert.equal(calc.rate.predicted, calc.rate.latest);
    // 1000 / 0.00008 = 12.500.000 / 50 hari.
    assert.equal(calc.dailyTarget, '250000.00');
    assert.equal(calc.status, 'ON_TRACK');
    assert.equal(calc.savingCapacityPerDay, null);

    assert.equal((await request(app).get(path).set('Authorization', other)).status, 404);
  });
});
