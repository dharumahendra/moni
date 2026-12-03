import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { HttpError } from '../lib/errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requestForecast } from '../services/forecastClient.js';
import { todayInJakarta } from '../validators/common.js';
import { forecastQuerySchema, historyQuerySchema } from '../validators/exchangeRates.js';

// FR-05 (API Design Overview di PRD): kurs terbaru yang sudah ditarik cron job.
export function createExchangeRateRouter({ prisma, config }) {
  const router = Router();

  router.get('/latest', async (req, res, next) => {
    try {
      const rates = await prisma.exchangeRate.findMany({
        orderBy: [{ targetCurrency: 'asc' }, { date: 'desc' }],
        distinct: ['baseCurrency', 'targetCurrency'],
      });

      res.json({ data: rates });
    } catch (err) {
      next(err);
    }
  });

  // Riwayat kurs satu mata uang (sparkline di frontend). Publik seperti /latest: datanya kurs umum.
  router.get('/history', async (req, res) => {
    const { target, days } = historyQuerySchema.parse(req.query);
    const { baseCurrency, trackedCurrencies } = config.exchangeRate;
    if (!trackedCurrencies.includes(target)) {
      throw new HttpError(400, 'UNKNOWN_CURRENCY', `Mata uang "${target}" tidak dipantau sistem`, { trackedCurrencies });
    }

    const from = new Date(`${todayInJakarta()}T00:00:00Z`);
    from.setUTCDate(from.getUTCDate() - (days - 1));
    const rows = await prisma.exchangeRate.findMany({
      where: { baseCurrency, targetCurrency: target, date: { gte: from } },
      orderBy: { date: 'asc' },
      select: { date: true, rate: true },
    });

    const points = rows.map((row) => ({
      date: row.date.toISOString().slice(0, 10),
      rate: row.rate.toString(),
      // "Rp per 1 unit mata uang tujuan", number supaya langsung bisa digambar.
      idrPerUnit: Number(new Prisma.Decimal(1).div(row.rate).toFixed(2)),
    }));
    const first = points[0];
    const last = points.at(-1);
    // Positif = rupiah melemah (harga 1 unit mata uang tujuan naik) selama rentang ini.
    const changePercent = points.length >= 2 ? Number((((last.idrPerUnit - first.idrPerUnit) / first.idrPerUnit) * 100).toFixed(2)) : null;

    res.json({ data: { baseCurrency, currency: target, days, points, changePercent } });
  });

  // FR-06 (API Design Overview di PRD): proxy ke ml-service -- backend narik histori dari
  // tabel EXCHANGE_RATE, ml-service yang menghitung prediksinya (lihat ml-service/README.md).
  router.get('/forecast', requireAuth({ config }), async (req, res) => {
    const { target, horizon, model, window } = forecastQuerySchema.parse(req.query);
    const { baseCurrency, trackedCurrencies } = config.exchangeRate;

    if (!trackedCurrencies.includes(target)) {
      throw new HttpError(400, 'UNKNOWN_CURRENCY', `Mata uang "${target}" tidak dipantau sistem`, {
        trackedCurrencies,
      });
    }

    const history = await prisma.exchangeRate.findMany({
      where: { baseCurrency, targetCurrency: target },
      orderBy: { date: 'desc' },
      take: config.forecast.historyDays,
    });

    const series = history
      .reverse()
      .map((row) => ({ date: row.date.toISOString().slice(0, 10), rate: row.rate.toNumber() }));

    const forecast = await requestForecast({ serviceUrl: config.forecast.serviceUrl, series, horizon, model, window });

    res.json({ data: forecast });
  });

  return router;
}
