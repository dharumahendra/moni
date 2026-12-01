import { Router } from 'express';
import { runDailyPipeline } from '../services/dailyPipeline.js';

// FR-05 (API Design Overview di PRD): "/internal/cron/fetch-exchange-rate" — dipanggil
// scheduler (node-cron di dalam proses, atau scheduler eksternal), bukan oleh user biasa.
// Diproteksi shared secret (bukan JWT user). Setelah kurs tersimpan, target harian semua
// goal aktif dihitung ulang (FR-07), lihat services/dailyPipeline.js.
export function createCronRouter({ prisma, config }) {
  const router = Router();

  router.post('/fetch-exchange-rate', async (req, res, next) => {
    const { internalCronSecret } = config.exchangeRate;

    if (internalCronSecret && req.get('x-internal-cron-secret') !== internalCronSecret) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const result = await runDailyPipeline({ prisma, config });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
