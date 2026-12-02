import { Prisma } from '@prisma/client';
import { daysBetween } from '../domain/sinkingFund.js';
import { HttpError } from '../lib/errors.js';
import { findOwnedOrThrow } from '../lib/ownership.js';
import { todayInJakarta } from '../validators/common.js';
import { createSavingCalculationService } from './savingCalculationService.js';

const DAY_MS = 86_400_000;
const RANGE_DAYS = { '30d': 30, '90d': 90 };
const ZERO = new Prisma.Decimal(0);
export const MAX_COMPLETION_DAYS = 3_650;

const toDate = (value) => new Date(`${value}T00:00:00Z`);
const isoDate = (date) => date.toISOString().slice(0, 10);
const addDays = (value, days) => isoDate(new Date(toDate(value).getTime() + days * DAY_MS));
const jakartaDate = (date) => todayInJakarta(date);
// Rupiah bulat sebagai number: langsung bisa dipakai Recharts/Chart.js.
const rupiah = (value) => Number(value.toFixed(0));

/**
 * FR-09 Burn-Down Forecasting Chart. Satuan semua garis: SISA KEBUTUHAN DANA dalam IDR
 * (biaya target dalam rupiah − tabungan terkumpul, minimal 0).
 *
 * - actual    (startDate..today): biaya target pada kurs aktual hari itu (kurs terakhir yang
 *             tersedia, carry-forward di akhir pekan/libur) − saldo kumulatif s.d. hari itu.
 *             Nilai hari ini = remainingIdr dashboard (kurs prediksi konservatif FR-07).
 * - ideal     (startDate..targetDate): garis lurus dari actual(startDate) ke 0 di targetDate.
 * - projected (today..targetDate): sisa hari ini dikurangi rata-rata kemampuan menabung per
 *             hari (savingCapacityPerDay). Kemampuan kosong/≤ 0 → garis datar (tidak ada progres).
 *
 * startDate = tanggal paling awal antara goal dibuat dan transaksi pertama, supaya histori
 * tabungan sebelum goal dibuat (mis. hasil import CSV) ikut terlihat; `range` memotong
 * bagian histori yang dikirim, bukan titik awal garis ideal.
 */
export function createBurnDownService({ prisma, config, savingCalculation }) {
  const calculator = savingCalculation ?? createSavingCalculationService({ prisma, config });

  async function dailyNetSavings(userId, today) {
    const groups = await prisma.transaction.groupBy({
      by: ['date', 'type'],
      where: { userId, date: { lte: toDate(today) } },
      _sum: { amount: true },
    });
    const byDate = new Map();
    for (const group of groups) {
      const key = isoDate(group.date);
      const amount = group._sum.amount ?? ZERO;
      const signed = group.type === 'INCOME' ? amount : amount.negated();
      byDate.set(key, (byDate.get(key) ?? ZERO).plus(signed));
    }
    return byDate;
  }

  async function rateHistory(currency, today) {
    return prisma.exchangeRate.findMany({
      where: { baseCurrency: config.exchangeRate.baseCurrency, targetCurrency: currency, date: { lte: toDate(today) } },
      orderBy: { date: 'asc' },
      select: { date: true, rate: true },
    });
  }

  return {
    async getForUser(userId, goalId, { range = '90d' } = {}, today = todayInJakarta()) {
      const goal = await findOwnedOrThrow(prisma.goal, { id: goalId, userId, resource: 'Target' });
      if (goal.status === 'CANCELLED') {
        throw new HttpError(409, 'GOAL_CANCELLED', 'Target yang sudah dibatalkan tidak dihitung lagi');
      }

      // Kalkulasi FR-07 hari ini (juga di-upsert, sama seperti dashboard) → titik sambung actual/projected.
      const [calc, netByDate, rates] = await Promise.all([
        calculator.calculateForGoal(goal, today),
        dailyNetSavings(userId, today),
        rateHistory(goal.targetCurrency, today),
      ]);

      const targetDate = isoDate(new Date(goal.targetDate));
      const firstTransaction = [...netByDate.keys()].sort()[0];
      const createdDate = jakartaDate(new Date(goal.createdAt));
      let startDate = firstTransaction && firstTransaction < createdDate ? firstTransaction : createdDate;
      if (startDate > today) startDate = today;

      // --- actual: histori per hari ---
      const targetAmount = new Prisma.Decimal(goal.targetAmount);
      const actual = new Map();
      let cumulative = ZERO;
      for (const [date, net] of netByDate) if (date < startDate) cumulative = cumulative.plus(net);
      let rateIndex = -1;
      for (let date = startDate; date <= today; date = addDays(date, 1)) {
        cumulative = cumulative.plus(netByDate.get(date) ?? ZERO);
        while (rateIndex + 1 < rates.length && isoDate(rates[rateIndex + 1].date) <= date) rateIndex += 1;
        // Sebelum kurs pertama tersedia: pakai kurs paling awal yang ada.
        const rate = rates[Math.max(rateIndex, 0)].rate;
        const required = targetAmount.div(rate);
        actual.set(date, Prisma.Decimal.max(required.minus(Prisma.Decimal.max(cumulative, 0)), 0));
      }
      const remainingToday = new Prisma.Decimal(calc.remainingIdr);
      actual.set(today, remainingToday);

      // --- ideal: garis lurus actual(startDate) → 0 di targetDate ---
      const idealStart = actual.get(startDate);
      const idealSpan = daysBetween(startDate, targetDate);
      const ideal = (date) => {
        if (idealSpan <= 0) return ZERO;
        const elapsed = daysBetween(startDate, date);
        return Prisma.Decimal.max(idealStart.times(idealSpan - elapsed).div(idealSpan), 0);
      };

      // --- projected: dari hari ini sampai targetDate ---
      const capacity = calc.savingCapacityPerDay === null ? ZERO : Prisma.Decimal.max(new Prisma.Decimal(calc.savingCapacityPerDay), 0);
      const projected = (date) => Prisma.Decimal.max(remainingToday.minus(capacity.times(daysBetween(today, date))), 0);

      const historyStart = RANGE_DAYS[range] ? maxDate(startDate, addDays(today, -(RANGE_DAYS[range] - 1))) : startDate;
      const endDate = targetDate > today ? targetDate : today;
      const series = [];
      for (let date = historyStart; date <= endDate; date = addDays(date, 1)) {
        series.push({
          date,
          ideal: date <= targetDate ? rupiah(ideal(date)) : null,
          actual: date <= today ? rupiah(actual.get(date)) : null,
          projected: date >= today ? rupiah(projected(date)) : null,
        });
      }

      const shortfall = targetDate >= today ? projected(targetDate) : remainingToday;
      const completionDate = projectedCompletionDate({ remainingToday, capacity, today });

      return {
        series,
        meta: {
          unit: 'IDR',
          currency: goal.targetCurrency,
          targetAmount: targetAmount.toFixed(2),
          targetDate,
          startDate,
          today,
          range,
          status: calc.status,
          savingCapacityPerDay: calc.savingCapacityPerDay,
          // Sisa kebutuhan yang diproyeksikan masih kurang di targetDate (0 = diproyeksikan tercapai).
          projectedShortfallIdr: rupiah(shortfall),
          // Kapan sisa diproyeksikan menyentuh 0 dengan laju tabung sekarang; null = tidak pernah.
          projectedCompletionDate: completionDate,
          // Murni dari garis projected. Beda dengan `status` (engine FR-07), yang tetap ON_TRACK
          // kalau belum ada pemasukan tercatat (data belum lengkap ≠ defisit).
          projectedOnTime: completionDate !== null && completionDate <= targetDate,
          forecast: { model: calc.forecast.model, fallback: calc.forecast.fallback },
        },
      };
    },
  };
}

function maxDate(a, b) {
  return a > b ? a : b;
}

function projectedCompletionDate({ remainingToday, capacity, today }) {
  if (remainingToday.lessThanOrEqualTo(0)) return today;
  if (capacity.lessThanOrEqualTo(0)) return null;
  const days = Number(remainingToday.div(capacity).ceil().toString());
  // Laju sangat kecil → ratusan tahun; tidak bermakna dan bisa melewati batas tanggal JS.
  return days > MAX_COMPLETION_DAYS ? null : addDays(today, days);
}
