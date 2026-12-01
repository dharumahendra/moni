import { Prisma } from '@prisma/client';
import { logger as defaultLogger } from '../lib/logger.js';
import { requestForecast as defaultRequestForecast } from './forecastClient.js';

// Horizon & model forecast untuk kalkulasi target (FR-07): 7 hari sesuai target kelayakan
// MAPE < 2% untuk prediksi 3–7 hari (docs/ML_Architecture.md), model default hasil
// docs/Model_Selection_Comparison.md.
export const PLANNING_FORECAST = { horizon: 7, model: 'linear_regression', window: 7 };

// Kurs aktual terbaru + prediksi jangka pendek untuk satu mata uang. Kalau ml-service mati
// atau menolak (mis. histori terlalu pendek), kalkulasi tetap jalan dengan kurs terakhir
// sebagai prediksi datar (`fallback: true`) -- sistem tidak boleh ikut mati karena AI service.
// Setelah ml-service gagal, fallback dipakai langsung selama jeda ini tanpa memanggil ml-service
// lagi. Tanpa jeda, setiap request dashboard menunggu retry (±300 ms) selama ml-service mati.
export const FORECAST_FAILURE_COOLDOWN_MS = 60_000;

export function createRateOutlookService({
  prisma,
  config,
  requestForecast = defaultRequestForecast,
  logger = defaultLogger,
  now = () => Date.now(),
}) {
  // Cache per mata uang per tanggal kurs terbaru: prediksi hanya berubah kalau ada kurs baru.
  const cache = new Map();
  // Mata uang → waktu kegagalan terakhir ml-service.
  const lastFailure = new Map();

  return {
    async get(targetCurrency) {
      const { baseCurrency } = config.exchangeRate;
      const history = await prisma.exchangeRate.findMany({
        where: { baseCurrency, targetCurrency },
        orderBy: { date: 'desc' },
        take: config.forecast.historyDays,
      });

      if (history.length === 0) return null;

      const latest = history[0];
      const cacheKey = `${targetCurrency}:${latest.date.toISOString().slice(0, 10)}`;
      if (cache.has(cacheKey)) return { latest, ...cache.get(cacheKey) };

      const fallback = { latest, predictedRates: [], model: null, mape: null, fallback: true };
      const failedAt = lastFailure.get(targetCurrency);
      if (failedAt !== undefined && now() - failedAt < FORECAST_FAILURE_COOLDOWN_MS) return fallback;

      const series = history
        .toReversed()
        .map((row) => ({ date: row.date.toISOString().slice(0, 10), rate: Number(row.rate.toString()) }));

      try {
        const payload = await requestForecast({ serviceUrl: config.forecast.serviceUrl, series, ...PLANNING_FORECAST });
        const forecast = {
          predictedRates: payload.predictions.map((point) => new Prisma.Decimal(String(point.predicted_rate))),
          model: payload.model,
          mape: payload.evaluation?.mape ?? null,
          fallback: false,
        };
        // Satu entri per mata uang: buang prediksi untuk tanggal kurs yang sudah lama.
        for (const key of cache.keys()) if (key.startsWith(`${targetCurrency}:`)) cache.delete(key);
        cache.set(cacheKey, forecast);
        lastFailure.delete(targetCurrency);
        return { latest, ...forecast };
      } catch (err) {
        // Fallback hanya "di-cache" selama cooldown, supaya prediksi dipakai lagi tak lama
        // setelah ml-service pulih.
        lastFailure.set(targetCurrency, now());
        logger.warn({ currency: targetCurrency, err: err.message }, 'Forecast gagal, pakai kurs terakhir (fallback)');
        return fallback;
      }
    },
  };
}
