import pg from 'pg';
import { logger } from './lib/logger.js';

export function createDb(databaseUrl) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL belum diset. Buat file .env di root project (lihat README).');
  }

  const pool = new pg.Pool({
    connectionString: databaseUrl,
    // Tanpa batas waktu, endpoint readiness bisa menggantung saat database mati.
    connectionTimeoutMillis: 5_000,
  });

  pool.on('error', (err) => {
    logger.error({ err }, 'Error tak terduga pada koneksi PostgreSQL');
  });

  return pool;
}
