// Railway menjalankan backend dengan TZ=Asia/Jakarta, CI dengan UTC. Diset sebelum koneksi pg
// dibuat supaya test ini meniru production (Node membaca perubahan TZ saat runtime).
process.env.TZ = 'Asia/Jakarta';

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createDb } from '../../src/db.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const TEST_SOURCE = 'health-integration-test';

describe('GET /health/ready dengan PostgreSQL', { skip: !hasDatabase && 'DATABASE_URL tidak diset' }, () => {
  let prisma;
  let db;

  before(async () => {
    ({ prisma } = await import('../../src/prisma.js'));
    db = createDb(process.env.DATABASE_URL);
    await prisma.exchangeRate.deleteMany({ where: { source: TEST_SOURCE } });
  });

  after(async () => {
    await prisma.exchangeRate.deleteMany({ where: { source: TEST_SOURCE } });
    await prisma.$disconnect();
    await db.end?.();
  });

  test('umur kurs dihitung benar walau proses berjalan di TZ Asia/Jakarta (bukan meleset 7 jam)', async () => {
    // Tanggal kurs lama & unik supaya tidak bentrok dengan file test lain; updated_at = sekarang.
    await prisma.exchangeRate.create({
      data: { baseCurrency: 'IDR', targetCurrency: 'USD', date: new Date('2001-01-01T00:00:00Z'), rate: '0.0001', source: TEST_SOURCE },
    });

    const res = await request(createApp({ db, config: { env: 'test' } })).get('/api/v1/health/ready');

    assert.equal(res.status, 200);
    assert.equal(res.body.exchangeRates.status, 'fresh');
    assert.ok(Math.abs(res.body.exchangeRates.ageHours) <= 0.1, `ageHours ${res.body.exchangeRates.ageHours}, seharusnya ±0`);
    assert.ok(Math.abs(Date.parse(res.body.exchangeRates.lastFetchedAt) - Date.now()) < 60_000, res.body.exchangeRates.lastFetchedAt);
  });
});
