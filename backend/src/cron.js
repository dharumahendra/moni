import cron from 'node-cron';
import { logger } from './lib/logger.js';
import { runDailyPipeline } from './services/dailyPipeline.js';

// Background worker (FR-05 → FR-07): dipanggil dari server.js, bukan app.js, supaya test lewat
// createApp()+supertest tidak pernah memicu cron job sungguhan. Ringkasan hasil dan error
// sudah dicatat runDailyPipeline; di sini cukup mencegah error membunuh proses.
export function startExchangeRateCron({ prisma, config }) {
  const { cronSchedule, cronTimezone } = config.exchangeRate;
  logger.info({ job: 'daily-pipeline', schedule: cronSchedule, timezone: cronTimezone }, 'Cron dijadwalkan');

  return cron.schedule(
    cronSchedule,
    async () => {
      try {
        await runDailyPipeline({ prisma, config });
      } catch {
        // Sudah dicatat level error oleh runDailyPipeline.
      }
    },
    // Eksplisit, supaya "23:59" selalu WIB walaupun TZ container lupa diset.
    { timezone: cronTimezone },
  );
}
