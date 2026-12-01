import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { seedCategories } from '../../src/lib/categories.js';
import { todayInJakarta } from '../../src/validators/common.js';
import { healthyDb, testAuthConfig } from '../helpers.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);

// Unik untuk file ini (file integration lain paralel: AUD, SGD, EUR).
const TEST_DOMAIN = '@dashboard-integration.test';
const TEST_SOURCE = 'dashboard-integration-test';
const CURRENCY = 'GBP';
const originalFetch = global.fetch;

const shiftDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

describe('GET /goals/:id/dashboard (FR-08) dengan PostgreSQL', { skip: !hasDatabase && 'DATABASE_URL tidak diset' }, () => {
  let prisma;
  let app;
  const today = todayInJakarta();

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

  before(async () => {
    ({ prisma } = await import('../../src/prisma.js'));
    app = createApp({
      db: healthyDb,
      prisma,
      config: { env: 'test', auth: testAuthConfig, forecast: { serviceUrl: 'http://ml-service.test', historyDays: 180 } },
    });
    await cleanup();
    await seedCategories(prisma);
    // 1 IDR = 0.00005 GBP (Rp20.000/GBP). skipDuplicates: database lokal mungkin berisi kurs asli.
    await prisma.exchangeRate.createMany({
      data: Array.from({ length: 10 }, (_, i) => ({
        baseCurrency: 'IDR',
        targetCurrency: CURRENCY,
        date: new Date(`${shiftDays(today, i - 9)}T00:00:00Z`),
        rate: '0.000050000000',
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

  test('satu request berisi seluruh data dashboard, transaksi terbaru, dan alert aktif saja', async () => {
    global.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    const auth = await login('sari');
    const other = await login('budi');

    const created = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', auth)
      .send({ destinationCountry: 'Inggris', targetCurrency: CURRENCY, targetDate: shiftDays(today, 100), targetAmount: '1000' });
    const goalId = created.body.data.goal.id;

    // 7 transaksi: dashboard hanya menampilkan 5 terbaru.
    for (let i = 7; i >= 1; i -= 1) {
      await request(app)
        .post('/api/v1/transactions')
        .set('Authorization', auth)
        .send({ date: shiftDays(today, -i), amount: i === 7 ? '5000000' : '10000', type: i === 7 ? 'INCOME' : 'EXPENSE', description: `trx-${i}` });
    }

    // Alert dibuat langsung (engine alert FR-10 menyusul di M11.1): yang sudah dibaca tidak ikut.
    const category = await prisma.category.findFirst({ where: { name: 'Hiburan' } });
    await prisma.alert.create({
      data: {
        goalId,
        type: 'RATE_WEAKENING',
        message: 'Rupiah melemah',
        budgetRecommendations: { create: [{ categoryId: category.id, cutAmount: '150000' }] },
      },
    });
    await prisma.alert.create({ data: { goalId, type: 'OLD', message: 'Sudah dibaca', isRead: true } });

    const started = performance.now();
    const res = await request(app).get(`/api/v1/goals/${goalId}/dashboard`).set('Authorization', auth);
    const elapsedMs = performance.now() - started;

    assert.equal(res.status, 200);
    const { dashboard } = res.body.data;
    assert.equal(dashboard.goal.destinationCountry, 'Inggris');
    assert.equal(dashboard.status, 'ON_TRACK');
    // 1000 / 0.00005 = 20.000.000; terkumpul 5.000.000 − 6 × 10.000 = 4.940.000.
    assert.deepEqual(dashboard.progress, { collectedIdr: '4940000.00', targetIdr: '20000000.00', remainingIdr: '15060000.00', percentage: 24.7 });
    assert.equal(dashboard.daysRemaining, 100);
    assert.equal(dashboard.dailyTarget, '150600.00');
    assert.equal(dashboard.latestRate.currency, CURRENCY);
    assert.equal(dashboard.latestRate.idrPerUnit, '20000.00');
    assert.equal(dashboard.ratePrediction.fallback, true);
    assert.deepEqual(dashboard.recentTransactions.map((t) => t.description), ['trx-1', 'trx-2', 'trx-3', 'trx-4', 'trx-5']);
    assert.deepEqual(dashboard.activeAlerts.map((a) => a.type), ['RATE_WEAKENING']);
    assert.deepEqual(
      dashboard.activeAlerts[0].recommendations.map((rec) => [rec.categoryId, rec.categoryName, rec.categoryType, rec.cutAmount]),
      [[category.id, 'Hiburan', 'NON_ESSENTIAL', '150000']],
    );
    assert.deepEqual(dashboard.warnings, []);
    assert.ok(elapsedMs < 2000, `dashboard terlalu lambat: ${elapsedMs.toFixed(0)} ms`);

    // Kalkulasi hari ini ikut tersimpan, sama seperti endpoint saving-calculation.
    assert.equal(await prisma.savingCalculation.count({ where: { goalId } }), 1);

    assert.equal((await request(app).get(`/api/v1/goals/${goalId}/dashboard`).set('Authorization', other)).status, 404);
    assert.equal((await request(app).get(`/api/v1/goals/${goalId}/dashboard`)).status, 401);
  });

  test('goal dibatalkan tetap bisa dibuka, dengan warning GOAL_CANCELLED', async () => {
    const auth = await login('tono');
    const created = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', auth)
      .send({ targetCurrency: CURRENCY, targetDate: shiftDays(today, 30), targetAmount: '500' });
    const goalId = created.body.data.goal.id;
    await request(app).delete(`/api/v1/goals/${goalId}`).set('Authorization', auth);

    const res = await request(app).get(`/api/v1/goals/${goalId}/dashboard`).set('Authorization', auth);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.dashboard.goal.status, 'CANCELLED');
    assert.equal(res.body.data.dashboard.progress, null);
    assert.deepEqual(res.body.data.dashboard.warnings.map((w) => w.code), ['GOAL_CANCELLED']);
  });
});
