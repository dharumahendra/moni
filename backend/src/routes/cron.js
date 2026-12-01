import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { HttpError } from '../lib/errors.js';
import { runDailyPipeline } from '../services/dailyPipeline.js';
import { runExchangeRateBackfillJob } from '../services/exchangeRateJob.js';
import { backfillBodySchema } from '../validators/exchangeRates.js';

// Perbandingan waktu-konstan: hash dulu supaya panjang sama (timingSafeEqual menolak panjang
// berbeda) dan lama perbandingan tidak membocorkan berapa karakter yang sudah cocok.
const digest = (value) => createHash('sha256').update(String(value)).digest();
const secretMatches = (provided, expected) => typeof provided === 'string' && timingSafeEqual(digest(provided), digest(expected));

// FR-05 (API Design Overview di PRD): "/internal/cron/*" — dipanggil scheduler (node-cron di
// dalam proses, atau scheduler eksternal) / operator, bukan oleh user biasa. Diproteksi
// shared secret (bukan JWT user).
export function createCronRouter({ prisma, config }) {
  const router = Router();

  router.use((req, res, next) => {
    const { internalCronSecret } = config.exchangeRate;
    if (!internalCronSecret) {
      // Lokal/test boleh tanpa secret. Di production endpoint ini ditutup sampai secret diset,
      // supaya siapa pun tidak bisa memicu pipeline/backfill yang berat.
      if (config.env === 'production') {
        return next(new HttpError(503, 'CRON_SECRET_NOT_CONFIGURED', 'INTERNAL_CRON_SECRET belum diset'));
      }
      return next();
    }
    if (!secretMatches(req.get('x-internal-cron-secret'), internalCronSecret)) {
      return next(new HttpError(401, 'UNAUTHORIZED', 'Header x-internal-cron-secret tidak valid'));
    }
    next();
  });

  // Setelah kurs tersimpan, target harian semua goal aktif dihitung ulang (FR-07),
  // lihat services/dailyPipeline.js.
  router.post('/fetch-exchange-rate', async (req, res) => {
    res.json(await runDailyPipeline({ prisma, config }));
  });

  // Isi histori kurs (data training FR-06) di environment yang database-nya tidak bisa diakses
  // dari luar (mis. Railway staging), sama seperti `npm run db:backfill-rates`. Idempotent (upsert).
  router.post('/backfill-exchange-rate', async (req, res) => {
    const { from, to } = backfillBodySchema.parse(req.body ?? {});
    res.json(await runExchangeRateBackfillJob({ prisma, config, startDate: from, endDate: to }));
  });

  return router;
}
