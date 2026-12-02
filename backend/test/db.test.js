import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { buildPoolConfig, createDb } from '../src/db.js';
import { checkConfig } from '../src/lib/productionChecks.js';

const RDS_URL = 'postgres://moni:rahasia@moni.abc123.ap-southeast-1.rds.amazonaws.com:5432/moni?sslmode=require';

describe('Koneksi pg ke Amazon RDS (SSL)', () => {
  test('tanpa CA file: URL dipakai apa adanya (lokal, Railway)', () => {
    const config = buildPoolConfig('postgres://app@localhost:5432/app_db');
    assert.equal(config.connectionString, 'postgres://app@localhost:5432/app_db');
    assert.equal(config.ssl, undefined);
  });

  test('dengan CA file: sertifikat diverifikasi memakai CA itu dan sslmode dibuang dari URL', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rds-ca-'));
    const caFile = join(dir, 'global-bundle.pem');
    writeFileSync(caFile, '-----BEGIN CERTIFICATE-----\nAMAZON-RDS-CA\n-----END CERTIFICATE-----\n');

    const config = buildPoolConfig(RDS_URL, { sslCaFile: caFile });

    assert.deepEqual(config.ssl, { ca: '-----BEGIN CERTIFICATE-----\nAMAZON-RDS-CA\n-----END CERTIFICATE-----\n', rejectUnauthorized: true });
    assert.doesNotMatch(config.connectionString, /sslmode/);
    assert.match(config.connectionString, /moni\.abc123\.ap-southeast-1\.rds\.amazonaws\.com:5432\/moni$/);
    assert.equal(config.connectionTimeoutMillis, 5_000);
  });

  test('CA file yang tidak ada → gagal saat start (bukan diam-diam tanpa verifikasi)', () => {
    assert.throws(() => createDb(RDS_URL, { sslCaFile: '/tidak/ada.pem' }), /ENOENT/);
  });

  test('production dengan sslmode di DATABASE_URL tapi tanpa DATABASE_SSL_CA_FILE → warning', () => {
    const base = {
      env: 'production',
      corsOrigin: 'https://moni-tor.vercel.app',
      trustProxy: 1,
      databaseUrl: RDS_URL,
      auth: { jwtSecret: 'a'.repeat(64), jwtRefreshSecret: 'b'.repeat(64), cookieSameSite: 'none' },
      exchangeRate: { internalCronSecret: 'c'.repeat(64) },
    };

    assert.match(checkConfig(base).warnings.join(), /DATABASE_SSL_CA_FILE/);
    assert.deepEqual(checkConfig({ ...base, databaseSslCaFile: '/certs/rds-global-bundle.pem' }).warnings, []);
  });
});
