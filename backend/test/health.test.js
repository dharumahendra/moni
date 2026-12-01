import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

// Database palsu: test tidak butuh PostgreSQL sungguhan, jadi cepat dan jalan di mana saja.
const healthyDb = { query: async () => ({ rows: [{ '?column?': 1 }] }) };
const brokenDb = {
  query: async () => {
    throw new Error('connection refused');
  },
};

describe('GET /api/v1/health', () => {
  test('mengembalikan 200 walaupun database mati', async () => {
    const res = await request(createApp({ db: brokenDb })).get('/api/v1/health');

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  test('menampilkan commit yang sedang berjalan (dipakai smoke test deploy)', async () => {
    const res = await request(createApp({ db: healthyDb, config: { commitSha: 'abc123' } })).get('/api/v1/health');

    assert.equal(res.body.commit, 'abc123');
  });
});

describe('GET /api/v1/health/ready', () => {
  const HOUR = 3_600_000;
  const dbWithLastFetch = (date) => ({ query: async () => ({ rows: [{ last_fetched_at: date }] }) });

  test('kurs ditarik < 48 jam lalu → 200 ready', async () => {
    const lastFetch = new Date(Date.now() - 5 * HOUR);
    const res = await request(createApp({ db: dbWithLastFetch(lastFetch) })).get('/api/v1/health/ready');

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ready');
    assert.equal(res.body.database, 'up');
    assert.equal(res.body.exchangeRates.status, 'fresh');
    assert.equal(res.body.exchangeRates.lastFetchedAt, lastFetch.toISOString());
    assert.equal(res.body.exchangeRates.staleAfterHours, 48);
  });

  test('kurs basi (> 48 jam) → 200 degraded, bukan 503 (supaya deploy perbaikan tidak terblokir)', async () => {
    const res = await request(createApp({ db: dbWithLastFetch(new Date(Date.now() - 50 * HOUR)) })).get('/api/v1/health/ready');

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'degraded');
    assert.equal(res.body.exchangeRates.status, 'stale');
    assert.ok(res.body.exchangeRates.ageHours >= 50);
  });

  test('batas basi bisa diatur lewat config', async () => {
    const app = createApp({
      db: dbWithLastFetch(new Date(Date.now() - 5 * HOUR)),
      config: { exchangeRate: { staleAfterHours: 2 } },
    });
    const res = await request(app).get('/api/v1/health/ready');

    assert.equal(res.body.exchangeRates.status, 'stale');
  });

  test('belum ada kurs sama sekali → degraded dengan status missing', async () => {
    const res = await request(createApp({ db: dbWithLastFetch(null) })).get('/api/v1/health/ready');

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'degraded');
    assert.deepEqual(res.body.exchangeRates, { status: 'missing', lastFetchedAt: null, ageHours: null, staleAfterHours: 48 });
  });

  test('mengembalikan 503 saat database tidak bisa dihubungi', async () => {
    const res = await request(createApp({ db: brokenDb })).get('/api/v1/health/ready');

    assert.equal(res.status, 503);
    assert.deepEqual(res.body, { status: 'not_ready', database: 'down' });
  });
});

describe('X-Request-Id', () => {
  test('setiap response membawa request id baru', async () => {
    const app = createApp({ db: healthyDb });
    const [a, b] = await Promise.all([request(app).get('/api/v1/health'), request(app).get('/api/v1/health')]);

    assert.match(a.headers['x-request-id'], /^[0-9a-f-]{36}$/);
    assert.notEqual(a.headers['x-request-id'], b.headers['x-request-id']);
  });

  test('request id dari client/proxy diteruskan kalau formatnya wajar, diganti kalau tidak', async () => {
    const app = createApp({ db: healthyDb });

    const kept = await request(app).get('/api/v1/health').set('X-Request-Id', 'abc-12345-xyz');
    const replaced = await request(app).get('/api/v1/health').set('X-Request-Id', `bukan id valid! ${'x'.repeat(80)}`);

    assert.equal(kept.headers['x-request-id'], 'abc-12345-xyz');
    assert.match(replaced.headers['x-request-id'], /^[0-9a-f-]{36}$/);
  });
});

test('route yang tidak ada mengembalikan 404 JSON', async () => {
  const res = await request(createApp({ db: healthyDb })).get('/api/v1/tidak-ada');

  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: { code: 'NOT_FOUND', message: 'Not Found' } });
});
