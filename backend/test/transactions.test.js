import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { STANDARD_CATEGORIES } from '../src/lib/categories.js';
import { signAccessToken } from '../src/lib/jwt.js';
import { fakeTransactionPrisma, healthyDb, testAuthConfig } from './helpers.js';

const userA = { id: 'user-a', email: 'a@contoh.com' };
const userB = { id: 'user-b', email: 'b@contoh.com' };
const bearer = (user) => `Bearer ${signAccessToken(user, testAuthConfig)}`;

const FOOD = '11111111-1111-4111-8111-111111111111';
const FUN = '22222222-2222-4222-8222-222222222222';
const validExpense = { date: '2026-01-15', amount: '75000.50', type: 'EXPENSE', categoryId: FUN, description: 'Bioskop' };

function setup() {
  const prisma = fakeTransactionPrisma();
  const app = createApp({ db: healthyDb, prisma, config: { env: 'test', auth: testAuthConfig } });
  const as = (user) => ({
    post: (path, body) => request(app).post(path).set('Authorization', bearer(user)).send(body),
    get: (path) => request(app).get(path).set('Authorization', bearer(user)),
    put: (path, body) => request(app).put(path).set('Authorization', bearer(user)).send(body),
    delete: (path) => request(app).delete(path).set('Authorization', bearer(user)),
  });
  return { prisma, app, as };
}

describe('/api/v1/categories', () => {
  test('butuh access token', async () => {
    const { app } = setup();
    assert.equal((await request(app).get('/api/v1/categories')).status, 401);
  });

  test('mengembalikan kategori dan meng-cache hasilnya di memori', async () => {
    const { prisma, as } = setup();

    const first = await as(userA).get('/api/v1/categories');
    const second = await as(userB).get('/api/v1/categories');

    assert.equal(first.status, 200);
    assert.deepEqual(first.body.data.categories.map((c) => c.name), ['Makanan Pokok', 'Hiburan']);
    assert.deepEqual(second.body, first.body);
    assert.equal(prisma.categoryQueries, 1);
  });

  test('daftar kategori standar seimbang esensial/non-esensial dan namanya unik', () => {
    const names = STANDARD_CATEGORIES.map((c) => c.name);
    assert.equal(new Set(names).size, names.length);
    assert.equal(STANDARD_CATEGORIES.filter((c) => c.type === 'ESSENTIAL').length, 6);
    assert.equal(STANDARD_CATEGORIES.filter((c) => c.type === 'NON_ESSENTIAL').length, 6);
  });
});

describe('/api/v1/transactions', () => {
  test('semua endpoint butuh access token', async () => {
    const { app } = setup();

    for (const [method, path] of [['get', '/api/v1/transactions'], ['post', '/api/v1/transactions'], ['get', '/api/v1/transactions/x'], ['put', '/api/v1/transactions/x'], ['delete', '/api/v1/transactions/x']]) {
      const res = await request(app)[method](path);
      assert.equal(res.status, 401, `${method.toUpperCase()} ${path}`);
    }
  });

  test('POST membuat transaksi MANUAL milik user dari token, bukan dari body', async () => {
    const { prisma, as } = setup();

    const res = await as(userA).post('/api/v1/transactions', { ...validExpense, type: 'expense', userId: userB.id, source: 'CSV' });

    assert.equal(res.status, 201);
    const { transaction } = res.body.data;
    assert.equal(transaction.amount, '75000.50');
    assert.equal(transaction.type, 'EXPENSE');
    assert.equal(transaction.date, '2026-01-15');
    assert.equal(transaction.source, 'MANUAL');
    assert.deepEqual(transaction.category, { id: FUN, name: 'Hiburan', type: 'NON_ESSENTIAL' });
    assert.equal(prisma.transactions[0].userId, userA.id);
  });

  test('POST pemasukan tanpa kategori diperbolehkan', async () => {
    const { as } = setup();

    const res = await as(userA).post('/api/v1/transactions', { date: '2026-01-01', amount: 5000000, type: 'INCOME' });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.transaction.categoryId, null);
    assert.equal(res.body.data.transaction.category, null);
    assert.equal(res.body.data.transaction.amount, '5000000');
  });

  test('POST dengan data tidak valid → 400 VALIDATION_ERROR per field', async () => {
    const { as } = setup();

    const res = await as(userA).post('/api/v1/transactions', { date: '2999-01-01', amount: '-5', type: 'TRANSFER', categoryId: 'bukan-uuid' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(res.body.error.details.map((d) => d.field).sort(), ['amount', 'categoryId', 'date', 'type']);
  });

  test('POST dengan categoryId yang tidak ada → 400 UNKNOWN_CATEGORY', async () => {
    const { prisma, as } = setup();

    const res = await as(userA).post('/api/v1/transactions', { ...validExpense, categoryId: '99999999-9999-4999-8999-999999999999' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'UNKNOWN_CATEGORY');
    assert.equal(prisma.transactions.length, 0);
  });

  test('GET hanya menampilkan milik sendiri, terbaru dulu, dengan meta pagination', async () => {
    const { as } = setup();
    for (const date of ['2026-01-01', '2026-01-03', '2026-01-02']) {
      await as(userA).post('/api/v1/transactions', { ...validExpense, date });
    }
    await as(userB).post('/api/v1/transactions', validExpense);

    const res = await as(userA).get('/api/v1/transactions?perPage=2');

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.transactions.map((t) => t.date), ['2026-01-03', '2026-01-02']);
    assert.deepEqual(res.body.meta, { page: 1, perPage: 2, total: 3 });

    const page2 = await as(userA).get('/api/v1/transactions?perPage=2&page=2');
    assert.deepEqual(page2.body.data.transactions.map((t) => t.date), ['2026-01-01']);
  });

  test('GET filter rentang tanggal, jenis, dan kategori', async () => {
    const { as } = setup();
    await as(userA).post('/api/v1/transactions', { ...validExpense, date: '2026-01-01' });
    await as(userA).post('/api/v1/transactions', { ...validExpense, date: '2026-01-10', categoryId: FOOD });
    await as(userA).post('/api/v1/transactions', { date: '2026-01-20', amount: '100', type: 'INCOME' });

    const range = await as(userA).get('/api/v1/transactions?from=2026-01-05&to=2026-01-31');
    assert.deepEqual(range.body.data.transactions.map((t) => t.date), ['2026-01-20', '2026-01-10']);

    const income = await as(userA).get('/api/v1/transactions?type=income');
    assert.deepEqual(income.body.data.transactions.map((t) => t.type), ['INCOME']);

    const food = await as(userA).get(`/api/v1/transactions?categoryId=${FOOD}`);
    assert.deepEqual(food.body.data.transactions.map((t) => t.date), ['2026-01-10']);
  });

  test('GET dengan query tidak valid → 400', async () => {
    const { as } = setup();

    for (const query of ['from=2026-02-01&to=2026-01-01', 'perPage=500', 'page=0', 'type=TRANSFER']) {
      assert.equal((await as(userA).get(`/api/v1/transactions?${query}`)).status, 400, query);
    }
  });

  test('transaksi milik user lain dibalas 404 untuk GET, PUT, dan DELETE', async () => {
    const { prisma, as } = setup();
    const created = await as(userA).post('/api/v1/transactions', validExpense);
    const path = `/api/v1/transactions/${created.body.data.transaction.id}`;

    assert.equal((await as(userB).get(path)).status, 404);
    assert.equal((await as(userB).put(path, { amount: '1' })).status, 404);
    assert.equal((await as(userB).delete(path)).status, 404);
    assert.equal(prisma.transactions[0].amount, '75000.50');
  });

  test('PUT mengubah sebagian field dan bisa mengosongkan kategori', async () => {
    const { as } = setup();
    const created = await as(userA).post('/api/v1/transactions', validExpense);

    const res = await as(userA).put(`/api/v1/transactions/${created.body.data.transaction.id}`, { amount: 80000, categoryId: null });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.transaction.amount, '80000');
    assert.equal(res.body.data.transaction.category, null);
    assert.equal(res.body.data.transaction.description, 'Bioskop');
  });

  test('transaksi CSV hanya bisa diubah kategori/deskripsinya (409 untuk field lain)', async () => {
    const { prisma, as } = setup();
    const created = await as(userA).post('/api/v1/transactions', validExpense);
    prisma.transactions[0].source = 'CSV';
    const path = `/api/v1/transactions/${created.body.data.transaction.id}`;

    const locked = await as(userA).put(path, { amount: '1', categoryId: FOOD });
    assert.equal(locked.status, 409);
    assert.equal(locked.body.error.code, 'CSV_TRANSACTION_LOCKED');
    assert.deepEqual(locked.body.error.details, { lockedFields: ['amount'] });

    const recategorized = await as(userA).put(path, { categoryId: FOOD });
    assert.equal(recategorized.status, 200);
    assert.equal(recategorized.body.data.transaction.category.name, 'Makanan Pokok');
  });

  test('DELETE menghapus transaksi (hard delete)', async () => {
    const { prisma, as } = setup();
    const created = await as(userA).post('/api/v1/transactions', validExpense);
    const path = `/api/v1/transactions/${created.body.data.transaction.id}`;

    assert.equal((await as(userA).delete(path)).status, 204);
    assert.equal(prisma.transactions.length, 0);
    assert.equal((await as(userA).get(path)).status, 404);
  });
});
