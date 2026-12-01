import { Router } from 'express';
import { runExchangeRateBackfillJob, runExchangeRateFetchJob } from '../services/exchangeRateJob.js';
import { backfillBodySchema } from '../validators/exchangeRates.js';

// FR-05 (API Design Overview di PRD): "/internal/cron/*" — dipanggil scheduler (node-cron di
// dalam proses, atau scheduler eksternal) / operator, bukan oleh user biasa. Diproteksi
// shared secret, bukan JWT user.
export function createCronRouter({ prisma, config }) {
  const router = Router();

  router.use((req, res, next) => {
    const { internalCronSecret } = config.exchangeRate;
    if (internalCronSecret && req.get('x-internal-cron-secret') !== internalCronSecret) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
  });

  router.post('/fetch-exchange-rate', async (req, res) => {
    res.json(await runExchangeRateFetchJob({ prisma, config }));
  });

  // Isi histori kurs (data training FR-06) di environment yang database-nya tidak bisa diakses
  // dari luar (mis. Railway staging), sama seperti `npm run db:backfill-rates`. Idempotent (upsert).
  router.post('/backfill-exchange-rate', async (req, res) => {
    const { from, to } = backfillBodySchema.parse(req.body ?? {});
    res.json(await runExchangeRateBackfillJob({ prisma, config, startDate: from, endDate: to }));
  });

  return router;
}
