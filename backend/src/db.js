import { readFileSync } from 'node:fs';
import pg from 'pg';
import { logger } from './lib/logger.js';

/**
 * Konfigurasi pool pg. Dengan `sslCaFile` (mis. CA bundle Amazon RDS), sertifikat server
 * diverifikasi penuh memakai CA itu. Tanpa ini, `sslmode=require` di pg v8 berarti verify-full
 * dengan CA sistem Node, dan sertifikat RDS (ditandatangani CA Amazon) ditolak sehingga
 * GET /health/ready gagal. `sslmode` dibuang dari URL karena opsi di URL menimpa opsi `ssl`.
 * Prisma membaca DATABASE_URL yang sama (sslmode=require) lewat engine-nya sendiri.
 */
export function buildPoolConfig(databaseUrl, { sslCaFile } = {}) {
  const base = {
    // Tanpa batas waktu, endpoint readiness bisa menggantung saat database mati.
    connectionTimeoutMillis: 5_000,
  };
  if (!sslCaFile) return { ...base, connectionString: databaseUrl };

  const url = new URL(databaseUrl);
  url.searchParams.delete('sslmode');
  return { ...base, connectionString: url.toString(), ssl: { ca: readFileSync(sslCaFile, 'utf8'), rejectUnauthorized: true } };
}

export function createDb(databaseUrl, { sslCaFile = process.env.DATABASE_SSL_CA_FILE || undefined } = {}) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL belum diset. Buat file .env di root project (lihat README).');
  }

  const pool = new pg.Pool(buildPoolConfig(databaseUrl, { sslCaFile }));

  pool.on('error', (err) => {
    logger.error({ err }, 'Error tak terduga pada koneksi PostgreSQL');
  });

  return pool;
}
