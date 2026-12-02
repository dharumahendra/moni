import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { seedCategories } from '../../src/lib/categories.js';
import { todayInJakarta } from '../../src/validators/common.js';
import { healthyDb, testAuthConfig } from '../helpers.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);

// Unik untuk file ini. Kurs USD hanya dipakai file ini (health.test memakai tanggal 2001).
const TEST_DOMAIN = '@burndown-integration.test';
const TEST_SOURCE = 'burndown-integration-test';
const CURRENCY = 'USD';
const originalFetch = global.fetch;

const shiftDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

describe('GET /goals/:id/burn-down-chart (FR-09) dengan PostgreSQL', { skip: !hasDatabase && 'DATABASE_URL tidak diset' }, () => {
  let prisma;
  let app;
  const today = todayInJakarta();
  const point = (series, date) => series.find((p) => p.date === date);

  async function cleanup() {
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
    await prisma.exchangeRate.deleteMany({ where: { source: TEST_SOURCE } });
  }

  async function login(name) {
    const credentials = { email: `${name}${TEST_DOMAIN}`, password: 'rahasia123' };
    await request(app).post('/api/v1/auth/register').send({ name, ...credentials });
    const res = await request(app).post('/api/v1/auth/login').send(credentials);
    return `Bearer ${res.body.data.accessToken}`;
  }

  async function createGoal(auth, body) {
    const res = await request(app).post('/api/v1/goals').set('Authorization', auth).send({ targetCurrency: CURRENCY, ...body });
    return res.body.data.goal.id;
  }

  before(async () => {
    ({ prisma } = await import('../../src/prisma.js'));
    app = createApp({
      db: healthyDb,
      prisma,
      config: { env: 'test', auth: testAuthConfig, forecast: { serviceUrl: 'http://ml-service.test', historyDays: 180 } },
    });
    await cleanup();
    await seedCategories(prisma);
    // Rupiah melemah di tengah histori: Rp10.000/USD (H-20..H-11) lalu Rp12.500/USD (H-10..H).
    await prisma.exchangeRate.createMany({
      data: Array.from({ length: 21 }, (_, i) => ({
        baseCurrency: 'IDR',
        targetCurrency: CURRENCY,
        date: new Date(`${shiftDays(today, i - 20)}T00:00:00Z`),
        rate: i < 10 ? '0.000100000000' : '0.000080000000',
        source: TEST_SOURCE,
      })),
      skipDuplicates: true,
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  after(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  test('tiga garis: actual mengikuti kurs + saldo harian, ideal lurus ke 0, projected memakai laju tabung', async () => {
    // ml-service mati → prediksi datar (kurs terakhir), supaya angka deterministik.
    global.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    const auth = await login('rina');
    const other = await login('joko');
    const goalId = await createGoal(auth, { targetDate: shiftDays(today, 100), targetAmount: '1000' });

    await request(app).post('/api/v1/transactions').set('Authorization', auth).send({ date: shiftDays(today, -15), amount: '5000000', type: 'INCOME', description: 'gaji' });
    await request(app).post('/api/v1/transactions').set('Authorization', auth).send({ date: shiftDays(today, -5), amount: '1000000', type: 'EXPENSE', description: 'sewa' });

    const res = await request(app).get(`/api/v1/goals/${goalId}/burn-down-chart?range=all`).set('Authorization', auth);

    assert.equal(res.status, 200);
    const { series, meta } = res.body.data.burnDownChart;

    // Goal dibuat hari ini, tapi histori dimulai dari transaksi pertama (H-15) sampai targetDate (H+100).
    assert.equal(meta.startDate, shiftDays(today, -15));
    assert.equal(series.length, 116);
    assert.equal(series[0].date, shiftDays(today, -15));
    assert.equal(series.at(-1).date, shiftDays(today, 100));

    // actual = 1000 USD dalam rupiah pada kurs hari itu − saldo kumulatif.
    assert.equal(point(series, shiftDays(today, -15)).actual, 5_000_000); // 10.000.000 − 5.000.000
    assert.equal(point(series, shiftDays(today, -10)).actual, 7_500_000); // rupiah melemah: 12.500.000 − 5.000.000
    assert.equal(point(series, shiftDays(today, -5)).actual, 8_500_000); // 12.500.000 − 4.000.000
    assert.equal(point(series, today).actual, 8_500_000);
    assert.equal(point(series, shiftDays(today, 1)).actual, null);

    // ideal: 5.000.000 → 0 dalam 115 hari.
    assert.equal(series[0].ideal, 5_000_000);
    assert.equal(point(series, today).ideal, 4_347_826); // 5.000.000 × 100/115
    assert.equal(series.at(-1).ideal, 0);

    // projected: laju tabung 4.000.000 / 16 hari = 250.000/hari, menyambung dari actual hari ini.
    assert.equal(point(series, shiftDays(today, -1)).projected, null);
    assert.equal(point(series, today).projected, 8_500_000);
    assert.equal(point(series, shiftDays(today, 10)).projected, 6_000_000);
    assert.equal(point(series, shiftDays(today, 34)).projected, 0);

    assert.deepEqual(meta, {
      unit: 'IDR',
      currency: CURRENCY,
      targetAmount: '1000.00',
      targetDate: shiftDays(today, 100),
      startDate: shiftDays(today, -15),
      today,
      range: 'all',
      status: 'ON_TRACK',
      savingCapacityPerDay: '250000.00',
      projectedShortfallIdr: 0,
      projectedCompletionDate: shiftDays(today, 34),
      projectedOnTime: true,
      forecast: { model: null, fallback: true },
    });

    // range=30d memotong histori: tetap mulai H-15 karena histori lebih pendek dari 30 hari.
    const ranged = await request(app).get(`/api/v1/goals/${goalId}/burn-down-chart?range=30d`).set('Authorization', auth);
    assert.equal(ranged.body.data.burnDownChart.series[0].date, shiftDays(today, -15));

    assert.equal((await request(app).get(`/api/v1/goals/${goalId}/burn-down-chart?range=7d`).set('Authorization', auth)).status, 400);
    assert.equal((await request(app).get(`/api/v1/goals/${goalId}/burn-down-chart`).set('Authorization', other)).status, 404);
    assert.equal((await request(app).get(`/api/v1/goals/${goalId}/burn-down-chart`)).status, 401);
  });

  test('tanpa pemasukan: proyeksi datar, tidak pernah tercapai', async () => {
    const auth = await login('dewi');
    const goalId = await createGoal(auth, { targetDate: shiftDays(today, 30), targetAmount: '500' });

    const res = await request(app).get(`/api/v1/goals/${goalId}/burn-down-chart`).set('Authorization', auth);

    assert.equal(res.status, 200);
    const { series, meta } = res.body.data.burnDownChart;
    assert.equal(series.length, 31);
    assert.equal(series[0].actual, 6_250_000); // 500 / 0.00008
    assert.equal(series.at(-1).projected, 6_250_000);
    assert.equal(meta.range, '90d');
    // Engine FR-07 tidak menganggap "belum ada pemasukan" sebagai defisit; garis proyeksi tetap jujur.
    assert.equal(meta.status, 'ON_TRACK');
    assert.equal(meta.projectedCompletionDate, null);
    assert.equal(meta.projectedShortfallIdr, 6_250_000);
    assert.equal(meta.projectedOnTime, false);
  });

  test('goal dibatalkan → 409 GOAL_CANCELLED', async () => {
    const auth = await login('agus');
    const goalId = await createGoal(auth, { targetDate: shiftDays(today, 60), targetAmount: '100' });
    await request(app).delete(`/api/v1/goals/${goalId}`).set('Authorization', auth);

    const res = await request(app).get(`/api/v1/goals/${goalId}/burn-down-chart`).set('Authorization', auth);

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'GOAL_CANCELLED');
  });
});
