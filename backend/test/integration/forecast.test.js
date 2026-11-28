import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { healthyDb, testAuthConfig } from '../helpers.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);

// Domain & source unik supaya cleanup tidak menyentuh data milik file test lain (berjalan paralel).
const TEST_DOMAIN = '@forecast-integration.test';
const TEST_SOURCE = 'forecast-integration-test';
// Tanggal jauh di depan supaya baris test selalu menjadi histori "terbaru" yang diambil route,
// walaupun database lokal sudah berisi kurs asli hasil cron/backfill.
const FIRST_DAY = Date.UTC(2098, 0, 1);
const DAYS = 10;

const originalFetch = global.fetch;

describe('Alur auth → goal → kurs → forecast dengan PostgreSQL', { skip: !hasDatabase && 'DATABASE_URL tidak diset' }, () => {
  let prisma;
  let app;

  const cleanup = async () => {
    await prisma.exchangeRate.deleteMany({ where: { source: TEST_SOURCE } });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
  };

  before(async () => {
    ({ prisma } = await import('../../src/prisma.js'));
    app = createApp({
      db: healthyDb,
      prisma,
      config: { env: 'test', auth: testAuthConfig, forecast: { serviceUrl: 'http://ml-service.test', historyDays: 180 } },
    });
    await cleanup();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  after(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  test('forecast untuk mata uang goal memakai histori kurs dari tabel exchange_rates', async () => {
    const credentials = { email: `sari${TEST_DOMAIN}`, password: 'rahasia123' };
    await request(app).post('/api/v1/auth/register').send({ name: 'Sari', ...credentials });
    const login = await request(app).post('/api/v1/auth/login').send(credentials);
    const auth = `Bearer ${login.body.data.accessToken}`;

    const goal = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', auth)
      .send({ destinationCountry: 'Australia', targetCurrency: 'AUD', targetDate: '2099-06-01', targetAmount: '20000' });
    assert.equal(goal.status, 201);
    const { targetCurrency } = goal.body.data.goal;

    // Simulasi hasil cron/backfill (FR-05) untuk mata uang goal.
    await prisma.exchangeRate.createMany({
      data: Array.from({ length: DAYS }, (_, i) => ({
        baseCurrency: 'IDR',
        targetCurrency,
        // Kolom rate Decimal(18, 6).
        rate: (0.00009 + i * 0.000001).toFixed(6),
        date: new Date(FIRST_DAY + i * 86_400_000),
        source: TEST_SOURCE,
      })),
    });

    // ml-service di-mock: yang diuji di sini kontrak backend ↔ ml-service, bukan modelnya.
    let sent;
    global.fetch = async (url, init) => {
      sent = { url, body: JSON.parse(init.body) };
      return {
        ok: true,
        json: async () => ({
          model: 'linear_regression',
          window: 7,
          horizon: 3,
          predictions: [{ date: '2098-01-11', predicted_rate: 0.0001 }],
          evaluation: { mape: null, rmse: null, test_size: 0 },
        }),
      };
    };

    const res = await request(app)
      .get(`/api/v1/exchange-rates/forecast?target=${targetCurrency}&horizon=3`)
      .set('Authorization', auth);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.model, 'linear_regression');
    assert.equal(sent.url, 'http://ml-service.test/forecast');
    assert.equal(sent.body.horizon, 3);

    // Histori dikirim urut naik, dan diakhiri baris test (tanggal paling baru).
    const tail = sent.body.series.slice(-DAYS);
    assert.deepEqual(tail[0], { date: '2098-01-01', rate: 0.00009 });
    assert.deepEqual(tail.at(-1), { date: '2098-01-10', rate: 0.000099 });
    const dates = sent.body.series.map((point) => point.date);
    assert.deepEqual(dates, [...dates].sort());
  });

  test('ml-service mati → 503 FORECAST_SERVICE_UNAVAILABLE, backend tetap hidup', async () => {
    const credentials = { email: `tono${TEST_DOMAIN}`, password: 'rahasia123' };
    await request(app).post('/api/v1/auth/register').send({ name: 'Tono', ...credentials });
    const login = await request(app).post('/api/v1/auth/login').send(credentials);

    global.fetch = async () => {
      throw new TypeError('fetch failed');
    };

    const res = await request(app)
      .get('/api/v1/exchange-rates/forecast?target=AUD')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`);

    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'FORECAST_SERVICE_UNAVAILABLE');
    assert.equal((await request(app).get('/api/v1/health')).status, 200);
  });
});
