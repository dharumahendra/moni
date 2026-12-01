import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { signAccessToken } from '../src/lib/jwt.js';
import { fakeTransactionPrisma, healthyDb, testAuthConfig } from './helpers.js';

const userA = { id: 'user-a', email: 'a@contoh.com' };
const userB = { id: 'user-b', email: 'b@contoh.com' };
const bearer = (user) => `Bearer ${signAccessToken(user, testAuthConfig)}`;
const fixture = (name) => readFileSync(new URL(`./fixtures/csv/${name}`, import.meta.url));

const FOOD = '11111111-1111-4111-8111-111111111111';
const FUN = '22222222-2222-4222-8222-222222222222';
const UPLOAD = '/api/v1/transactions/upload-csv';

const MUTATION = Buffer.from(
  'Tanggal,Keterangan,Debit,Kredit\n01/02/2026,GAJI,,4.500.000\n02/02/2026,INDOMARET,85.000,\n03/02/2026,BIOSKOP CGV,50.000,\n04/02/2026,TRANSFER KE BUDI,100.000,\n',
);

function setup(csvUpload) {
  const prisma = fakeTransactionPrisma();
  const config = { env: 'test', auth: testAuthConfig, ...(csvUpload && { csvUpload }) };
  const app = createApp({ db: healthyDb, prisma, config });
  const upload = (user, buffer, fileName = 'mutasi.csv', contentType = 'text/csv') =>
    request(app).post(UPLOAD).set('Authorization', bearer(user)).attach('file', buffer, { filename: fileName, contentType });
  const as = (user) => ({
    get: (path) => request(app).get(path).set('Authorization', bearer(user)),
    delete: (path) => request(app).delete(path).set('Authorization', bearer(user)),
  });
  return { prisma, app, upload, as };
}

describe('POST /api/v1/transactions/upload-csv', () => {
  test('butuh access token', async () => {
    const { app } = setup();
    assert.equal((await request(app).post(UPLOAD).attach('file', MUTATION, 'mutasi.csv')).status, 401);
  });

  test('menyimpan transaksi source CSV milik user, auto-kategori, dan langsung muncul di GET /transactions', async () => {
    const { prisma, upload, as } = setup();

    const res = await upload(userA, MUTATION);

    assert.equal(res.status, 201);
    assert.deepEqual(
      { ...res.body.data, uploadId: undefined },
      { uploadId: undefined, fileName: 'mutasi.csv', status: 'COMPLETED', inserted: 4, categorized: 2, uncategorized: 2, skipped: 0, errors: [] },
    );
    assert.equal(prisma.csvUploads[0].status, 'COMPLETED');
    assert.ok(prisma.transactions.every((t) => t.userId === userA.id && t.source === 'CSV' && t.csvUploadId === res.body.data.uploadId));

    const listed = (await as(userA).get('/api/v1/transactions')).body.data.transactions;
    assert.equal(listed.length, 4);
    const byDescription = Object.fromEntries(listed.map((t) => [t.description, t]));
    assert.equal(byDescription.INDOMARET.categoryId, FOOD);
    assert.equal(byDescription['BIOSKOP CGV'].categoryId, FUN);
    assert.equal(byDescription.GAJI.type, 'INCOME');
    assert.equal(byDescription.GAJI.amount, '4500000');
    assert.equal(byDescription['TRANSFER KE BUDI'].categoryId, null);

    assert.equal((await as(userB).get('/api/v1/transactions')).body.meta.total, 0);
  });

  test('baris rusak dilewati dan dilaporkan, baris valid tetap tersimpan', async () => {
    const { upload } = setup();

    const res = await upload(userA, fixture('broken-rows.csv'));

    assert.equal(res.status, 201);
    assert.equal(res.body.data.inserted, 3);
    assert.equal(res.body.data.skipped, 5);
    assert.deepEqual(res.body.data.errors.map((e) => e.row), [3, 4, 5, 7, 9]);
  });

  test('upload ulang file yang sama tidak menggandakan transaksi', async () => {
    const { prisma, upload } = setup();
    await upload(userA, MUTATION);

    const again = await upload(userA, MUTATION);

    assert.equal(again.status, 422);
    assert.equal(again.body.error.code, 'CSV_NO_NEW_TRANSACTIONS');
    assert.equal(again.body.error.details.skipped, 4);
    assert.match(again.body.error.details.errors[0].reason, /Duplikat/);
    assert.equal(prisma.transactions.length, 4);
    assert.equal(prisma.csvUploads.length, 1);
  });

  test('mutasi yang tumpang tindih hanya menyimpan baris barunya; user lain tidak dianggap duplikat', async () => {
    const { prisma, upload } = setup();
    await upload(userA, MUTATION);

    const overlap = Buffer.from('Tanggal,Keterangan,Debit,Kredit\n04/02/2026,TRANSFER KE BUDI,100.000,\n05/02/2026,PLN,200.000,\n');
    const res = await upload(userA, overlap);
    const otherUser = await upload(userB, overlap);

    assert.equal(res.status, 201);
    assert.equal(res.body.data.inserted, 1);
    assert.equal(res.body.data.skipped, 1);
    assert.equal(otherUser.body.data.inserted, 2);
    assert.equal(prisma.transactions.length, 7);
  });

  test('transaksi kembar di file yang sama (dua kopi, nominal sama) tetap tersimpan dua-duanya', async () => {
    const { prisma, upload } = setup();
    const twins = Buffer.from('Tanggal,Keterangan,Jumlah\n2026-02-01,KOPI,-20000\n2026-02-01,KOPI,-20000\n');

    const res = await upload(userA, twins);

    assert.equal(res.body.data.inserted, 2);
    assert.equal(prisma.transactions.length, 2);
  });

  test('tanpa file → 400 FILE_REQUIRED', async () => {
    const { app } = setup();
    const res = await request(app).post(UPLOAD).set('Authorization', bearer(userA)).field('note', 'tanpa file');
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'FILE_REQUIRED');
  });

  test('file bukan CSV → 400 INVALID_FILE_TYPE', async () => {
    const { upload } = setup();
    const res = await upload(userA, Buffer.from('%PDF-1.7'), 'mutasi.pdf', 'application/pdf');
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'INVALID_FILE_TYPE');
  });

  test('.csv yang dikirim browser Windows sebagai application/vnd.ms-excel tetap diterima', async () => {
    const { upload } = setup();
    const res = await upload(userA, MUTATION, 'mutasi.csv', 'application/vnd.ms-excel');
    assert.equal(res.status, 201);
  });

  test('file melebihi batas ukuran → 413 FILE_TOO_LARGE', async () => {
    const { upload } = setup({ maxFileSizeBytes: 64, rateLimit: { windowMs: 60_000, max: 100 } });
    const res = await upload(userA, MUTATION);
    assert.equal(res.status, 413);
    assert.equal(res.body.error.code, 'FILE_TOO_LARGE');
  });

  test('header tidak dikenali → 400 INVALID_CSV_HEADER, file kosong → 400 EMPTY_CSV, tidak ada upload tercatat', async () => {
    const { prisma, upload } = setup();

    assert.equal((await upload(userA, fixture('not-a-csv.csv'))).body.error.code, 'INVALID_CSV_HEADER');
    assert.equal((await upload(userA, fixture('empty.csv'))).body.error.code, 'EMPTY_CSV');
    assert.equal(prisma.csvUploads.length, 0);
  });

  test('rate limit per user → 429 setelah melewati batas', async () => {
    const { upload } = setup({ maxFileSizeBytes: 2 * 1024 * 1024, rateLimit: { windowMs: 60_000, max: 1 } });

    assert.equal((await upload(userA, MUTATION)).status, 201);
    const limited = await upload(userA, MUTATION);
    assert.equal(limited.status, 429);
    assert.equal(limited.body.error.code, 'TOO_MANY_REQUESTS');
    // Kuota user lain terpisah.
    assert.equal((await upload(userB, MUTATION)).status, 201);
  });
});

describe('/api/v1/csv-uploads', () => {
  test('butuh access token', async () => {
    const { app } = setup();
    assert.equal((await request(app).get('/api/v1/csv-uploads')).status, 401);
    assert.equal((await request(app).delete('/api/v1/csv-uploads/x')).status, 401);
  });

  test('GET menampilkan riwayat upload milik user beserta jumlah transaksinya', async () => {
    const { upload, as } = setup();
    await upload(userA, MUTATION, 'februari.csv');

    const res = await as(userA).get('/api/v1/csv-uploads');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.uploads.length, 1);
    assert.equal(res.body.data.uploads[0].fileName, 'februari.csv');
    assert.equal(res.body.data.uploads[0].status, 'COMPLETED');
    assert.equal(res.body.data.uploads[0].transactionCount, 4);
    assert.deepEqual(res.body.meta, { page: 1, perPage: 20, total: 1 });
    assert.equal((await as(userB).get('/api/v1/csv-uploads')).body.data.uploads.length, 0);
  });

  test('DELETE menghapus upload dan transaksi CSV-nya tanpa menyentuh transaksi manual', async () => {
    const { prisma, upload, as, app } = setup();
    const { uploadId } = (await upload(userA, MUTATION)).body.data;
    await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', bearer(userA))
      .send({ date: '2026-02-02', amount: '85000', type: 'EXPENSE', description: 'INDOMARET' });

    assert.equal((await as(userB).delete(`/api/v1/csv-uploads/${uploadId}`)).status, 404);
    assert.equal((await as(userA).delete(`/api/v1/csv-uploads/${uploadId}`)).status, 204);

    assert.equal(prisma.csvUploads.length, 0);
    assert.deepEqual(prisma.transactions.map((t) => t.source), ['MANUAL']);
    assert.equal((await as(userA).delete(`/api/v1/csv-uploads/${uploadId}`)).status, 404);
  });
});
