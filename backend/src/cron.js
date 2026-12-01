import cron from 'node-cron';
import { runDailyPipeline } from './services/dailyPipeline.js';

// Background worker (FR-05 → FR-07): dipanggil dari server.js, bukan app.js, supaya test lewat
// createApp()+supertest tidak pernah memicu cron job sungguhan.
export function startExchangeRateCron({ prisma, config }) {
  const { cronSchedule } = config.exchangeRate;

  return cron.schedule(cronSchedule, async () => {
    try {
      const result = await runDailyPipeline({ prisma, config });
      console.log(`[cron] Kurs tersimpan: ${result.savedCount} pasangan mata uang (${result.date})`);
      console.log(`[cron] Target harian dihitung ulang: ${JSON.stringify(result.recalculation)}`);
    } catch (err) {
      console.error('[cron] Gagal menarik data kurs', err);
    }
  });
}
