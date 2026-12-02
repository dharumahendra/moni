import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { seedCategories } from '../../src/lib/categories.js';
import { todayInJakarta } from '../../src/validators/common.js';
import { healthyDb, testAuthConfig } from '../helpers.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);

// Integration test alur penuh (BACKEND_DEVOPS_PLAN M11.1): register → goal → upload CSV +
// transaksi manual → cron (kurs dimock melemah) → kalkulasi ulang → Smart Alert & rekomendasi
// → dashboard & endpoint alert. Mata uang JPY khusus file ini: cron hanya menghitung ulang goal
// dengan mata uang yang dipantau (trackedCurrencies), jadi goal milik file test lain tidak tersentuh.
const TEST_DOMAIN = '@full-flow.test';
const TEST_SOURCE = 'full-flow-test';
const CURRENCY = 'JPY';
const STABLE_RATE = 0.0095; // 1 IDR = 0.0095 JPY (±Rp105/JPY)
const TODAY_RATE = 0.0094; // hari ini rupiah melemah...
const PREDICTED_RATE = 0.0092; // ...dan diprediksi terus melemah
const originalFetch = global.fetch;

const shiftDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const ddmmyyyy = (iso) => iso.split('-').reverse().join('/');

describe('Alur penuh sistem → Smart Alert (FR-10/FR-11) dengan PostgreSQL', { skip: !hasDatabase && 'DATABASE_URL tidak diset' }, () => {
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

  // Frankfurter & ml-service palsu.
  function mockExternalServices() {
    global.fetch = async (url, init) => {
      const target = String(url);
      if (target.startsWith('https://frankfurter.test/latest')) {
        return { ok: true, json: async () => ({ amount: 1, base: 'IDR', date: today, rates: { [CURRENCY]: TODAY_RATE } }) };
      }
      if (target === 'http://ml-service.test/forecast') {
        const body = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            model: body.model,
            predictions: Array.from({ length: body.horizon }, (_, i) => ({ date: shiftDays(today, i + 1), predicted_rate: PREDICTED_RATE })),
            evaluation: { mape: 0.6, rmse: 0, test_size: 7 },
          }),
        };
      }
      throw new TypeError(`fetch tak terduga: ${target}`);
    };
  }

  before(async () => {
    ({ prisma } = await import('../../src/prisma.js'));
    app = createApp({
      db: healthyDb,
      prisma,
      config: {
        env: 'test',
        auth: testAuthConfig,
        forecast: { serviceUrl: 'http://ml-service.test', historyDays: 180 },
        exchangeRate: {
          apiBaseUrl: 'https://frankfurter.test',
          baseCurrency: 'IDR',
          trackedCurrencies: [CURRENCY],
          source: TEST_SOURCE,
          cronSchedule: '59 23 * * *',
          staleAfterHours: 48,
        },
      },
    });
    await cleanup();
    await seedCategories(prisma);
    // Histori 30 hari kurs stabil sebelum hari ini.
    await prisma.exchangeRate.createMany({
      data: Array.from({ length: 30 }, (_, i) => ({
        baseCurrency: 'IDR',
        targetCurrency: CURRENCY,
        date: new Date(`${shiftDays(today, i - 30)}T00:00:00Z`),
        rate: String(STABLE_RATE),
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

  test('register → goal → CSV + manual → cron → alert & rekomendasi → dashboard → tandai dibaca', async () => {
    mockExternalServices();
    const auth = await login('nadia');
    const other = await login('rudi');
    const api = (method, path, token = auth) => request(app)[method](`/api/v1${path}`).set('Authorization', token);

    // 1. Goal: ¥500.000 ke Jepang dalam 180 hari.
    const goal = (await api('post', '/goals').send({ destinationCountry: 'Jepang', targetCurrency: CURRENCY, targetDate: shiftDays(today, 180), targetAmount: '500000' })).body.data.goal;

    // 2. Mutasi CSV: gaji + pengeluaran yang dikategorikan otomatis. Bioskop (Hiburan) melonjak
    //    dari Rp200.000 (bulan lalu) ke Rp600.000 (30 hari terakhir).
    const csv = [
      'Tanggal,Keterangan,Debit,Kredit',
      `${ddmmyyyy(shiftDays(today, -45))},BIOSKOP CGV,200.000,`,
      `${ddmmyyyy(shiftDays(today, -40))},GAJI PART TIME,,3.000.000`,
      `${ddmmyyyy(shiftDays(today, -20))},BIOSKOP CGV,300.000,`,
      `${ddmmyyyy(shiftDays(today, -5))},BIOSKOP XXI,300.000,`,
      `${ddmmyyyy(shiftDays(today, -3))},NETFLIX.COM,186.000,`,
    ].join('\n');
    const uploaded = await api('post', '/transactions/upload-csv').attach('file', Buffer.from(csv), 'mutasi.csv');
    assert.equal(uploaded.status, 201);
    assert.equal(uploaded.body.data.inserted, 5);

    // 3. Transaksi manual: pemasukan + makan di luar yang dikategorikan user sendiri.
    const categories = (await api('get', '/categories')).body.data.categories;
    const makanDiLuar = categories.find((c) => c.name === 'Makan di Luar');
    await api('post', '/transactions').send({ date: shiftDays(today, -10), amount: '2000000', type: 'INCOME', description: 'Freelance' });
    await api('post', '/transactions').send({ date: shiftDays(today, -15), amount: '800000', type: 'EXPENSE', categoryId: makanDiLuar.id, description: 'Traktir teman' });

    // Sebelum cron: belum ada alert.
    assert.deepEqual((await api('get', '/alerts')).body.data.alerts, []);

    // 4. Cron harian: tarik kurs (melemah) → hitung ulang → alert.
    const cron = await request(app).post('/api/v1/internal/cron/fetch-exchange-rate');
    assert.equal(cron.status, 200);
    assert.equal(cron.body.savedCount, 1);
    assert.equal(cron.body.recalculation.processed, 1);
    assert.equal(cron.body.recalculation.byStatus.DEFICIT, 1);
    assert.equal(cron.body.recalculation.alertsCreated, 3);

    // Anti-spam: cron kedua di hari yang sama tidak membuat alert baru.
    assert.equal((await request(app).post('/api/v1/internal/cron/fetch-exchange-rate')).body.recalculation.alertsCreated, 0);

    // 5. Alert & rekomendasi.
    const alerts = (await api('get', '/alerts?isRead=false')).body;
    assert.equal(alerts.meta.total, 3);
    const byType = Object.fromEntries(alerts.data.alerts.map((alert) => [alert.type, alert]));
    assert.deepEqual(Object.keys(byType).sort(), ['DEFICIT_RISK', 'OVERSPENDING', 'RATE_WEAKENING']);

    // Kekurangan jauh lebih besar dari yang bisa dipangkas → tiap kategori non-esensial dipotong
    // maksimal 40%, terbesar dulu. Transportasi/kategori esensial tidak pernah disarankan.
    const cuts = (alert) => alert.recommendations.map((rec) => [rec.categoryName, rec.cutAmount]);
    assert.deepEqual(cuts(byType.DEFICIT_RISK), [
      ['Makan di Luar', '320000'],
      ['Hiburan', '240000'],
      ['Langganan Digital', '74000'],
    ]);
    assert.deepEqual(cuts(byType.RATE_WEAKENING), cuts(byType.DEFICIT_RISK));
    // Lonjakan Hiburan +200% → kembalikan ke level bulan lalu (dibatasi 40%).
    assert.deepEqual(cuts(byType.OVERSPENDING), [['Hiburan', '240000']]);
    assert.match(byType.DEFICIT_RISK.message, /melebihi rata-rata kemampuan menabungmu/);
    // Terhadap kurs aktual hari ini: 0,0094 / 0,0092 − 1 = 2,17%.
    assert.match(byType.RATE_WEAKENING.message, /Rupiah diprediksi melemah 2,17% terhadap JPY/);
    assert.match(byType.OVERSPENDING.message, /Hiburan \(\+200%\)/);

    const recs = await api('get', `/alerts/${byType.OVERSPENDING.id}/recommendations`);
    assert.equal(recs.status, 200);
    assert.deepEqual(recs.body.data.recommendations.map((rec) => [rec.categoryName, rec.categoryType, rec.cutAmount]), [['Hiburan', 'NON_ESSENTIAL', '240000']]);

    // 6. Dashboard menampilkan status & alert aktif dalam satu request.
    const dashboard = (await api('get', `/goals/${goal.id}/dashboard`)).body.data.dashboard;
    assert.equal(dashboard.status, 'DEFICIT');
    assert.deepEqual(dashboard.reasons.sort(), ['EXCEEDS_SAVING_CAPACITY', 'RATE_WEAKENING']);
    assert.equal(dashboard.latestRate.date, today);
    assert.equal(dashboard.progress.collectedIdr, '3214000.00');
    assert.equal(dashboard.activeAlerts.length, 3);

    // 6b. Burn-down chart (FR-09) menyambung dengan dashboard: actual hari ini = sisa di dashboard,
    // dan proyeksi DEFICIT tidak menyentuh 0 sebelum tenggat.
    const chart = (await api('get', `/goals/${goal.id}/burn-down-chart?range=all`)).body.data.burnDownChart;
    const todayPoint = chart.series.find((p) => p.date === today);
    assert.equal(todayPoint.actual, Math.round(Number(dashboard.progress.remainingIdr)));
    assert.equal(todayPoint.projected, todayPoint.actual);
    assert.equal(chart.meta.status, 'DEFICIT');
    assert.equal(chart.meta.projectedOnTime, false);
    assert.ok(chart.meta.projectedShortfallIdr > 0);

    // 7. Isolasi user & tandai dibaca.
    assert.equal((await api('get', '/alerts', other)).body.meta.total, 0);
    assert.equal((await api('get', `/alerts/${byType.RATE_WEAKENING.id}/recommendations`, other)).status, 404);
    assert.equal((await api('patch', `/alerts/${byType.RATE_WEAKENING.id}/read`, other)).status, 404);

    const read = await api('patch', `/alerts/${byType.RATE_WEAKENING.id}/read`);
    assert.equal(read.status, 200);
    assert.equal(read.body.data.alert.isRead, true);
    assert.equal((await api('get', '/alerts?isRead=false')).body.meta.total, 2);
    assert.equal((await api('get', `/alerts?isRead=true&goalId=${goal.id}`)).body.meta.total, 1);
    assert.equal((await api('get', `/goals/${goal.id}/dashboard`)).body.data.dashboard.activeAlerts.length, 2);
    assert.equal((await api('get', '/alerts?isRead=maybe')).status, 400);
  });
});
