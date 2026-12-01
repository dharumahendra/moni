import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { signAccessToken } from '../src/lib/jwt.js';
import { fakeTransactionPrisma, healthyDb, testAuthConfig } from './helpers.js';

const bearer = (id) => `Bearer ${signAccessToken({ id, email: `${id}@contoh.com` }, testAuthConfig)}`;
const trx = { date: '2026-01-10', amount: '10000', type: 'EXPENSE' };

describe('Security pass (M11.2)', () => {
  test('header keamanan helmet terpasang dan X-Powered-By tidak ada', async () => {
    const res = await request(createApp({ db: healthyDb })).get('/api/v1/health');

    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.match(res.headers['strict-transport-security'], /max-age=/);
    assert.equal(res.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  test('error 500 tidak membocorkan pesan/stack internal', async () => {
    const prisma = {
      transaction: {
        findMany: async () => {
          throw new Error('connect ECONNREFUSED postgres://app:rahasia@db:5432/app_db');
        },
        count: async () => 0,
      },
    };
    const app = createApp({ db: healthyDb, prisma, config: { env: 'test', auth: testAuthConfig } });

    const res = await request(app).get('/api/v1/transactions').set('Authorization', bearer('user-a'));

    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { error: { code: 'INTERNAL_ERROR', message: 'Internal Server Error' } });
    assert.doesNotMatch(JSON.stringify(res.body), /rahasia|postgres|at /);
  });

  describe('rate limit endpoint tulis', () => {
    const newApp = () =>
      createApp({
        db: healthyDb,
        prisma: fakeTransactionPrisma(),
        config: { env: 'test', auth: testAuthConfig, writeRateLimit: { windowMs: 60_000, max: 2 } },
      });

    test('POST ke-3 dalam jendela → 429, GET tidak dihitung', async () => {
      const app = newApp();
      const post = () => request(app).post('/api/v1/transactions').set('Authorization', bearer('user-a')).send(trx);

      assert.equal((await post()).status, 201);
      assert.equal((await request(app).get('/api/v1/transactions').set('Authorization', bearer('user-a'))).status, 200);
      assert.equal((await post()).status, 201);
      const limited = await post();
      assert.equal(limited.status, 429);
      assert.equal(limited.body.error.code, 'TOO_MANY_REQUESTS');
      assert.equal((await request(app).get('/api/v1/transactions').set('Authorization', bearer('user-a'))).status, 200);
    });

    test('kuota per user, bukan per IP (pengguna satu jaringan kampus tidak saling menghabiskan)', async () => {
      const app = newApp();
      const post = (user) => request(app).post('/api/v1/transactions').set('Authorization', bearer(user)).send(trx);

      await post('user-a');
      await post('user-a');
      assert.equal((await post('user-a')).status, 429);
      assert.equal((await post('user-b')).status, 201);
    });

    test('tanpa token valid → kuota per IP', async () => {
      const app = newApp();
      const post = () => request(app).post('/api/v1/transactions').send(trx);

      assert.equal((await post()).status, 401);
      assert.equal((await post()).status, 401);
      assert.equal((await post()).status, 429);
    });
  });
});
