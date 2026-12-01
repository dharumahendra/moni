import { runExchangeRateFetchJob } from './exchangeRateJob.js';
import { createSavingCalculationService } from './savingCalculationService.js';

// Pipeline harian: tarik kurs (FR-05) → hitung ulang target semua goal aktif (FR-07).
// Kegagalan kalkulasi tidak menggagalkan penarikan kurs: kurs tetap tersimpan, dan error
// dicatat di `recalculation.error` + log supaya bisa dijalankan ulang.
export async function runDailyPipeline({ prisma, config, logger = console }) {
  const fetchResult = await runExchangeRateFetchJob({ prisma, config });

  let recalculation;
  try {
    recalculation = await createSavingCalculationService({ prisma, config, logger }).recalculateAllActive();
  } catch (err) {
    logger.error('[cron] Gagal menghitung ulang target harian', err);
    recalculation = { error: err.message };
  }

  return { ...fetchResult, recalculation };
}
