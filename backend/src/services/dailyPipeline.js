import { logger as defaultLogger } from '../lib/logger.js';
import { createAlertService } from './alertService.js';
import { runExchangeRateFetchJob } from './exchangeRateJob.js';
import { createSavingCalculationService } from './savingCalculationService.js';

// Pipeline harian: tarik kurs (FR-05) → hitung ulang target semua goal aktif (FR-07) → buat
// Smart Alert + rekomendasi pemangkasan untuk goal yang berisiko (FR-10/FR-11).
// Kegagalan kalkulasi tidak menggagalkan penarikan kurs: kurs tetap tersimpan, dan error
// dicatat di `recalculation.error` + log supaya bisa dijalankan ulang.
// Setiap run menulis satu log ringkasan (`job: daily-pipeline`) berisi hasil dan durasinya;
// gagal total dicatat level `error` supaya kurs basi tidak terjadi diam-diam.
export async function runDailyPipeline({ prisma, config, logger = defaultLogger }) {
  const log = logger.child ? logger.child({ job: 'daily-pipeline' }) : logger;
  const startedAt = Date.now();

  let fetchResult;
  try {
    fetchResult = await runExchangeRateFetchJob({ prisma, config });
  } catch (err) {
    log.error({ err, durationMs: Date.now() - startedAt }, 'Penarikan kurs gagal total, kurs tidak ter-update');
    throw err;
  }

  let recalculation;
  try {
    const alertService = createAlertService({ prisma });
    recalculation = await createSavingCalculationService({ prisma, config, logger: log }).recalculateAllActive({
      currencies: config.exchangeRate.trackedCurrencies,
      afterCalculate: (goal, result, today) => alertService.evaluateGoal(goal, result, today),
    });
  } catch (err) {
    log.error({ err }, 'Gagal menghitung ulang target harian');
    recalculation = { error: err.message };
  }

  const result = { ...fetchResult, recalculation };
  const degraded =
    fetchResult.missingCurrencies.length > 0 || Boolean(recalculation.error) || recalculation.failed > 0 || recalculation.alertFailures > 0;
  log[degraded ? 'warn' : 'info'](
    {
      rateDate: fetchResult.date,
      savedCount: fetchResult.savedCount,
      missingCurrencies: fetchResult.missingCurrencies,
      recalculation,
      durationMs: Date.now() - startedAt,
    },
    degraded ? 'Pipeline harian selesai dengan sebagian gagal' : 'Pipeline harian selesai',
  );
  return result;
}
