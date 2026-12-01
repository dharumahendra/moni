import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { seedCategories } from '../../src/lib/categories.js';
import { todayInJakarta } from '../../src/validators/common.js';
import { healthyDb, testAuthConfig } from '../helpers.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);

// Domain, sumber kurs, dan mata uang unik untuk file ini (file integration lain berjalan
// paralel: forecast.test.js memakai AUD, savingCalculation.test.js memakai SGD).
const TEST_DOMAIN = '@csv-integration.test';
const TEST_SOURCE = 'csv-integration-test';
const CURRENCY = 'EUR';
const originalFetch = global.fetch;

const shiftDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const ddmmyyyy = (iso) => iso.split('-').reverse().join('/');

describe('Alur upload CSV → transaksi → saving calculation dengan PostgreSQL', { skip: !hasDatabase && 'DATABASE_URL tidak diset' }, () => {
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
    // Kurs EUR beberapa hari terakhir. skipDuplicates: database lokal mungkin sudah berisi kurs asli.
    await prisma.exchangeRate.createMany({
      data: Array.from({ length: 10 }, (_, i) => ({
        baseCurrency: 'IDR',
        targetCurrency: CURRENCY,
        date: new Date(`${shiftDays(today, i - 9)}T00:00:00Z`),
        rate: '0.000055000000',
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

  test('upload → GET /transactions → saldo saving calculation → upload ulang ditolak → hapus upload', async () => {
    // ml-service dianggap mati: saving calculation memakai fallback kurs terakhir.
    global.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    const auth = await login('rani');
    const other = await login('joko');

    const goal = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', auth)
      .send({ targetCurrency: CURRENCY, targetDate: shiftDays(today, 365), targetAmount: '5000' });
    const goalPath = `/api/v1/goals/${goal.body.data.goal.id}/saving-calculation`;
    assert.equal((await request(app).get(goalPath).set('Authorization', auth)).body.data.savingCalculation.collectedIdr, '0.00');

    // Transaksi manual yang harus tetap ada setelah upload CSV dihapus.
    await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', auth)
      .send({ date: today, amount: '100000', type: 'INCOME', description: 'Uang saku' });

    const d1 = ddmmyyyy(shiftDays(today, -3));
    const d2 = ddmmyyyy(shiftDays(today, -2));
    const csv = Buffer.from(
      `Tanggal,Keterangan,Debit,Kredit\n${d1},GAJI PART TIME,,3.000.000\n${d2},GRAB GRABCAR,"45.500,50",\n${d2},NETFLIX.COM,186.000,\nrusak,Baris rusak,1,\n`,
    );

    const uploaded = await request(app).post('/api/v1/transactions/upload-csv').set('Authorization', auth).attach('file', csv, 'mutasi.csv');
    assert.equal(uploaded.status, 201);
    assert.equal(uploaded.body.data.inserted, 3);
    assert.equal(uploaded.body.data.categorized, 2);
    assert.deepEqual(uploaded.body.data.errors.map((e) => e.row), [5]);
    const { uploadId } = uploaded.body.data;

    // Tersimpan di tabel transactions yang sama dengan FR-03, presisi Decimal utuh.
    const stored = await prisma.transaction.findMany({ where: { csvUploadId: uploadId }, include: { category: true }, orderBy: { amount: 'asc' } });
    assert.deepEqual(
      stored.map((t) => [t.amount.toString(), t.type, t.source, t.category?.name ?? null]),
      [
        ['45500.5', 'EXPENSE', 'CSV', 'Transportasi'],
        ['186000', 'EXPENSE', 'CSV', 'Langganan Digital'],
        ['3000000', 'INCOME', 'CSV', null],
      ],
    );
    assert.equal((await prisma.csvUpload.findUnique({ where: { id: uploadId } })).status, 'COMPLETED');

    const listed = await request(app).get('/api/v1/transactions').set('Authorization', auth);
    assert.equal(listed.body.meta.total, 4);
    assert.equal(listed.body.data.transactions.filter((t) => t.source === 'CSV').length, 3);
    assert.equal((await request(app).get('/api/v1/transactions').set('Authorization', other)).body.meta.total, 0);

    // Saldo = 100.000 (manual) + 3.000.000 − 45.500,50 − 186.000 (CSV).
    const afterUpload = (await request(app).get(goalPath).set('Authorization', auth)).body.data.savingCalculation;
    assert.equal(afterUpload.collectedIdr, '2868499.50');

    const again = await request(app).post('/api/v1/transactions/upload-csv').set('Authorization', auth).attach('file', csv, 'mutasi.csv');
    assert.equal(again.status, 422);
    assert.equal(again.body.error.code, 'CSV_NO_NEW_TRANSACTIONS');
    assert.equal(await prisma.transaction.count({ where: { csvUploadId: { not: null }, user: { email: `rani${TEST_DOMAIN}` } } }), 3);

    const uploads = await request(app).get('/api/v1/csv-uploads').set('Authorization', auth);
    assert.deepEqual(uploads.body.data.uploads.map((u) => [u.id, u.transactionCount]), [[uploadId, 3]]);

    assert.equal((await request(app).delete(`/api/v1/csv-uploads/${uploadId}`).set('Authorization', other)).status, 404);
    assert.equal((await request(app).delete(`/api/v1/csv-uploads/${uploadId}`).set('Authorization', auth)).status, 204);

    const remaining = await request(app).get('/api/v1/transactions').set('Authorization', auth);
    assert.deepEqual(remaining.body.data.transactions.map((t) => [t.source, t.description]), [['MANUAL', 'Uang saku']]);
    assert.equal(await prisma.csvUpload.count({ where: { id: uploadId } }), 0);
    assert.equal((await request(app).get(goalPath).set('Authorization', auth)).body.data.savingCalculation.collectedIdr, '100000.00');
  });
});
