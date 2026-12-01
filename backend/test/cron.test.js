import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

const healthyDb = { query: async () => ({ rows: [{ '?column?': 1 }] }) };
const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

function baseConfig(internalCronSecret) {
  return {
    exchangeRate: {
      apiBaseUrl: 'https://api.frankfurter.dev/v1',
      baseCurrency: 'IDR',
      trackedCurrencies: ['AUD'],
      source: 'frankfurter',
      internalCronSecret,
    },
  };
}

function fakePrisma() {
  return {
    exchangeRate: { upsert: async (args) => ({ id: 'fake', ...args.create }) },
    goal: { findMany: async () => [] },
    $transaction: (promises) => Promise.all(promises),
  };
}

describe('POST /api/v1/internal/cron/fetch-exchange-rate', () => {
  test('jalan tanpa secret kalau INTERNAL_CRON_SECRET belum diset', async () => {
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ amount: 1, base: 'IDR', date: '2026-09-24', rates: { AUD: 0.00008 } }),
    });

    const res = await request(createApp({ db: healthyDb, prisma: fakePrisma(), config: baseConfig(undefined) })).post(
      '/api/v1/internal/cron/fetch-exchange-rate',
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.savedCount, 1);
    assert.deepEqual(res.body.recalculation, {
      processed: 0,
      failed: 0,
      byStatus: { ON_TRACK: 0, AT_RISK: 0, DEFICIT: 0 },
      achieved: 0,
      alertsCreated: 0,
      alertFailures: 0,
    });
  });

  test('menolak request tanpa header secret yang benar', async () => {
    const res = await request(createApp({ db: healthyDb, prisma: fakePrisma(), config: baseConfig('rahasia') })).post(
      '/api/v1/internal/cron/fetch-exchange-rate',
    );
    const wrong = await request(createApp({ db: healthyDb, prisma: fakePrisma(), config: baseConfig('rahasia') }))
      .post('/api/v1/internal/cron/fetch-exchange-rate')
      .set('x-internal-cron-secret', 'rahasia-salah-dan-lebih-panjang');

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
    assert.equal(wrong.status, 401);
  });

  test('di production tanpa INTERNAL_CRON_SECRET endpoint ditutup (503), bukan terbuka', async () => {
    const res = await request(
      createApp({ db: healthyDb, prisma: fakePrisma(), config: { ...baseConfig(undefined), env: 'production' } }),
    ).post('/api/v1/internal/cron/fetch-exchange-rate');

    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'CRON_SECRET_NOT_CONFIGURED');
  });

  test('menerima request dengan header secret yang benar', async () => {
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ amount: 1, base: 'IDR', date: '2026-09-24', rates: { AUD: 0.00008 } }),
    });

    const res = await request(createApp({ db: healthyDb, prisma: fakePrisma(), config: baseConfig('rahasia') }))
      .post('/api/v1/internal/cron/fetch-exchange-rate')
      .set('x-internal-cron-secret', 'rahasia');

    assert.equal(res.status, 200);
  });
});

describe('POST /api/v1/internal/cron/backfill-exchange-rate', () => {
  test('menolak request tanpa header secret yang benar', async () => {
    const res = await request(createApp({ db: healthyDb, prisma: fakePrisma(), config: baseConfig('rahasia') }))
      .post('/api/v1/internal/cron/backfill-exchange-rate')
      .send({ from: '2026-01-01', to: '2026-01-02' });

    assert.equal(res.status, 401);
  });

  test('menarik histori pada rentang yang diminta dan menyimpannya', async () => {
    let requestedUrl;
    global.fetch = async (url) => {
      requestedUrl = String(url);
      return {
        ok: true,
        json: async () => ({
          amount: 1,
          base: 'IDR',
          start_date: '2026-01-01',
          end_date: '2026-01-02',
          rates: { '2026-01-01': { AUD: 0.00008 }, '2026-01-02': { AUD: 0.000081 } },
        }),
      };
    };

    const res = await request(createApp({ db: healthyDb, prisma: fakePrisma(), config: baseConfig('rahasia') }))
      .post('/api/v1/internal/cron/backfill-exchange-rate')
      .set('x-internal-cron-secret', 'rahasia')
      .send({ from: '2026-01-01', to: '2026-01-02' });

    assert.equal(res.status, 200);
    assert.match(requestedUrl, /2026-01-01\.\.2026-01-02/);
    assert.equal(res.body.dayCount, 2);
    assert.equal(res.body.savedCount, 2);
  });

  test('tanpa body memakai default 2 tahun terakhir', async () => {
    let requestedUrl;
    global.fetch = async (url) => {
      requestedUrl = String(url);
      return { ok: true, json: async () => ({ amount: 1, base: 'IDR', rates: {} }) };
    };

    const res = await request(createApp({ db: healthyDb, prisma: fakePrisma(), config: baseConfig(undefined) })).post(
      '/api/v1/internal/cron/backfill-exchange-rate',
    );

    assert.equal(res.status, 200);
    const today = new Date().toISOString().slice(0, 10);
    assert.equal(res.body.endDate, today);
    assert.equal(Number(today.slice(0, 4)) - Number(res.body.startDate.slice(0, 4)), 2);
    assert.ok(requestedUrl.includes(`..${today}`));
  });

  test('rentang terbalik ditolak 400', async () => {
    const res = await request(createApp({ db: healthyDb, prisma: fakePrisma(), config: baseConfig(undefined) }))
      .post('/api/v1/internal/cron/backfill-exchange-rate')
      .send({ from: '2026-02-01', to: '2026-01-01' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });
});
