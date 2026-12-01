import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { STANDARD_CATEGORIES, seedCategories } from '../../src/lib/categories.js';
import { healthyDb, testAuthConfig } from '../helpers.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);

// Domain unik per file test supaya cleanup tidak menghapus user milik file test lain.
const TEST_DOMAIN = '@transactions-integration.test';

describe('Alur kategori → transaksi dengan PostgreSQL', { skip: !hasDatabase && 'DATABASE_URL tidak diset' }, () => {
  let prisma;
  let app;

  const cleanup = () => prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });

  async function login(name) {
    const credentials = { email: `${name}${TEST_DOMAIN}`, password: 'rahasia123' };
    await request(app).post('/api/v1/auth/register').send({ name, ...credentials });
    const res = await request(app).post('/api/v1/auth/login').send(credentials);
    return `Bearer ${res.body.data.accessToken}`;
  }

  before(async () => {
    ({ prisma } = await import('../../src/prisma.js'));
    app = createApp({ db: healthyDb, prisma, config: { env: 'test', auth: testAuthConfig } });
    await cleanup();
    // Seed dijalankan dua kali untuk membuktikan idempotent.
    await seedCategories(prisma);
    await seedCategories(prisma);
  });

  after(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  test('seed kategori idempotent dan tersedia lewat GET /categories', async () => {
    const auth = await login('sari');

    const res = await request(app).get('/api/v1/categories').set('Authorization', auth);

    assert.equal(res.status, 200);
    const names = res.body.data.categories.map((c) => c.name);
    for (const { name } of STANDARD_CATEGORIES) assert.ok(names.includes(name), name);
    assert.equal(await prisma.category.count({ where: { name: { in: STANDARD_CATEGORIES.map((c) => c.name) } } }), STANDARD_CATEGORIES.length);
  });

  test('create income & expense → filter → update → delete, terisolasi per user', async () => {
    const auth = await login('budi');
    const other = await login('tono');
    const categories = (await request(app).get('/api/v1/categories').set('Authorization', auth)).body.data.categories;
    const coffee = categories.find((c) => c.name === 'Kopi/Snack');

    const income = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', auth)
      .send({ date: '2026-02-01', amount: '4500000', type: 'INCOME', description: 'Gaji' });
    assert.equal(income.status, 201);

    const expense = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', auth)
      .send({ date: '2026-02-10', amount: '35000.75', type: 'EXPENSE', categoryId: coffee.id });
    assert.equal(expense.status, 201);
    const expenseId = expense.body.data.transaction.id;

    // Presisi Decimal(14,2) dan kolom DATE tersimpan apa adanya.
    const stored = await prisma.transaction.findUnique({ where: { id: expenseId } });
    assert.equal(stored.amount.toString(), '35000.75');
    assert.equal(stored.date.toISOString(), '2026-02-10T00:00:00.000Z');
    assert.equal(stored.source, 'MANUAL');

    const unknownCategory = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', auth)
      .send({ date: '2026-02-10', amount: '1', type: 'EXPENSE', categoryId: '99999999-9999-4999-8999-999999999999' });
    assert.equal(unknownCategory.status, 400);
    assert.equal(unknownCategory.body.error.code, 'UNKNOWN_CATEGORY');

    const ranged = await request(app).get('/api/v1/transactions?from=2026-02-05&to=2026-02-28').set('Authorization', auth);
    assert.deepEqual(ranged.body.data.transactions.map((t) => t.id), [expenseId]);
    assert.equal(ranged.body.data.transactions[0].category.type, 'NON_ESSENTIAL');
    assert.deepEqual(ranged.body.meta, { page: 1, perPage: 20, total: 1 });

    const all = await request(app).get('/api/v1/transactions').set('Authorization', auth);
    assert.equal(all.body.meta.total, 2);

    assert.equal((await request(app).get(`/api/v1/transactions/${expenseId}`).set('Authorization', other)).status, 404);
    assert.equal((await request(app).get('/api/v1/transactions').set('Authorization', other)).body.meta.total, 0);

    const updated = await request(app).put(`/api/v1/transactions/${expenseId}`).set('Authorization', auth).send({ amount: '40000' });
    assert.equal(updated.body.data.transaction.amount, '40000');

    assert.equal((await request(app).delete(`/api/v1/transactions/${expenseId}`).set('Authorization', auth)).status, 204);
    assert.equal(await prisma.transaction.count({ where: { id: expenseId } }), 0);
  });
});
