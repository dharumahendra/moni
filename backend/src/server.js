import { createApp } from './app.js';
import { config } from './config.js';
import { createDb } from './db.js';
import { prisma } from './prisma.js';
import { startExchangeRateCron } from './cron.js';
import { logger } from './lib/logger.js';
import { checkConfig } from './lib/productionChecks.js';

// Konfigurasi berbahaya → gagal start (Railway tetap menjalankan deployment lama karena
// healthcheck tidak pernah hijau). Yang sekadar kurang ideal → warn di log.
const { errors, warnings } = checkConfig(config);
for (const warning of warnings) logger.warn(warning);
if (errors.length > 0) {
  throw new Error(`Konfigurasi tidak valid:\n- ${errors.join('\n- ')}`);
}

const db = createDb(config.databaseUrl, { sslCaFile: config.databaseSslCaFile });
const app = createApp({ db, prisma, config, corsOrigin: config.corsOrigin });

const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.env, commit: config.commitSha ?? null }, 'Backend berjalan');
});

const exchangeRateCron = startExchangeRateCron({ prisma, config });

// Docker/Azure mengirim SIGTERM saat container dihentikan: selesaikan request yang
// sedang jalan dan tutup koneksi database sebelum keluar.
function shutdown(signal) {
  logger.info({ signal }, 'Sinyal diterima, menutup server');
  exchangeRateCron.stop();
  server.close(async () => {
    await Promise.all([db.end(), prisma.$disconnect()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
