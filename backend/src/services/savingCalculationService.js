import { Prisma } from '@prisma/client';
import { averageSavingCapacity, calculateSavingPlan, daysBetween } from '../domain/sinkingFund.js';
import { HttpError } from '../lib/errors.js';
import { logger as defaultLogger } from '../lib/logger.js';
import { findOwnedOrThrow } from '../lib/ownership.js';
import { todayInJakarta } from '../validators/common.js';
import { createRateOutlookService } from './rateOutlookService.js';

// Jendela histori transaksi untuk menghitung rata-rata kemampuan menabung per hari.
export const SAVING_CAPACITY_WINDOW_DAYS = 90;
// Berapa kalkulasi sebelumnya yang dirata-rata sebagai pembanding lonjakan target harian.
const BASELINE_CALCULATIONS = 30;

const toDate = (value) => new Date(`${value}T00:00:00Z`);
const isoDate = (date) => date.toISOString().slice(0, 10);
const ZERO = new Prisma.Decimal(0);

// FR-07: ambil data (goal, transaksi, kurs, prediksi), hitung lewat domain/sinkingFund.js,
// lalu simpan satu baris SavingCalculation per goal per hari (upsert → idempotent).
export function createSavingCalculationService({ prisma, config, rateOutlook, logger = defaultLogger }) {
  const outlookService = rateOutlook ?? createRateOutlookService({ prisma, config, logger });

  // Catatan: tabungan dihitung per user, bukan per goal (Σ income − Σ expense semua transaksi),
  // sesuai BACKEND_DEVOPS_PLAN M9.2. Kalau user punya beberapa goal aktif, saldo yang sama
  // dipakai untuk setiap goal.
  async function sumByType(userId, dateFilter) {
    const groups = await prisma.transaction.groupBy({
      by: ['type'],
      where: { userId, ...(dateFilter && { date: dateFilter }) },
      _sum: { amount: true },
      _min: { date: true },
    });
    const find = (type) => groups.find((group) => group.type === type);
    const firstDates = groups.map((group) => group._min.date).filter(Boolean).map(isoDate).sort();
    return {
      income: find('INCOME')?._sum.amount ?? ZERO,
      expense: find('EXPENSE')?._sum.amount ?? ZERO,
      firstDate: firstDates[0] ?? null,
    };
  }

  async function baselineDailyTarget(goalId, today) {
    const previous = await prisma.savingCalculation.findMany({
      where: { goalId, date: { lt: toDate(today) } },
      orderBy: { date: 'desc' },
      take: BASELINE_CALCULATIONS,
      select: { dailyTarget: true },
    });
    const positive = previous.map((row) => row.dailyTarget).filter((value) => value.greaterThan(0));
    if (positive.length === 0) return null;
    return positive.reduce((sum, value) => sum.plus(value), ZERO).div(positive.length);
  }

  async function calculateForGoal(goal, today = todayInJakarta()) {
    const outlook = await outlookService.get(goal.targetCurrency);
    if (!outlook) {
      throw new HttpError(503, 'RATES_UNAVAILABLE', `Belum ada data kurs ${goal.targetCurrency}; jalankan penarikan kurs terlebih dahulu`);
    }

    const windowStart = new Date(toDate(today).getTime() - (SAVING_CAPACITY_WINDOW_DAYS - 1) * 86_400_000);
    const [allTime, recent, baseline] = await Promise.all([
      sumByType(goal.userId),
      sumByType(goal.userId, { gte: windowStart, lte: toDate(today) }),
      baselineDailyTarget(goal.id, today),
    ]);

    const savingCapacity = averageSavingCapacity({ ...recent, today, windowDays: SAVING_CAPACITY_WINDOW_DAYS });
    const plan = calculateSavingPlan({
      targetAmount: goal.targetAmount,
      latestRate: outlook.latest.rate,
      predictedRates: outlook.predictedRates,
      collected: allTime.income.minus(allTime.expense),
      today,
      targetDate: isoDate(new Date(goal.targetDate)),
      savingCapacity,
      baselineDailyTarget: baseline,
    });

    const fields = {
      rateId: outlook.latest.id,
      dailyTarget: plan.dailyTarget,
      predictedRate: plan.predictedRate,
      status: plan.status,
    };
    const saved = await prisma.savingCalculation.upsert({
      where: { goalId_date: { goalId: goal.id, date: toDate(today) } },
      create: { goalId: goal.id, date: toDate(today), ...fields },
      update: fields,
    });

    // Goal otomatis ACHIEVED begitu dana cukup (status ini memang ditentukan engine FR-07).
    if (plan.achieved && goal.status === 'ACTIVE') {
      await prisma.goal.update({ where: { id: goal.id }, data: { status: 'ACHIEVED' } });
    }

    return toResponse({ saved, plan, outlook, savingCapacity, goal, today });
  }

  return {
    calculateForGoal,

    // GET /goals/:id/saving-calculation: selalu hitung ulang supaya transaksi/goal yang baru
    // diubah langsung tercermin (prediksi kurs di-cache, jadi murah).
    async getForUser(userId, goalId) {
      const goal = await findOwnedOrThrow(prisma.goal, { id: goalId, userId, resource: 'Target' });
      if (goal.status === 'CANCELLED') {
        throw new HttpError(409, 'GOAL_CANCELLED', 'Target yang sudah dibatalkan tidak dihitung lagi');
      }
      return calculateForGoal(goal);
    },

    // Dipanggil setelah cron kurs (FR-05 → FR-07). Satu goal gagal tidak menghentikan yang lain.
    // `currencies`: hanya goal dengan mata uang ini (yang kursnya baru ditarik) yang dihitung ulang.
    // `afterCalculate(goal, result)`: langkah lanjutan per goal (alert FR-10), mengembalikan jumlah
    // alert yang dibuat. Gagalnya dicatat terpisah, tidak membatalkan kalkulasi yang sudah tersimpan.
    async recalculateAllActive({ currencies, afterCalculate } = {}) {
      const today = todayInJakarta();
      const goals = await prisma.goal.findMany({
        where: { status: 'ACTIVE', ...(currencies && { targetCurrency: { in: currencies } }) },
      });
      const summary = { processed: 0, failed: 0, byStatus: { ON_TRACK: 0, AT_RISK: 0, DEFICIT: 0 }, achieved: 0 };
      if (afterCalculate) Object.assign(summary, { alertsCreated: 0, alertFailures: 0 });

      for (const goal of goals) {
        let result;
        try {
          result = await calculateForGoal(goal, today);
          summary.processed += 1;
          summary.byStatus[result.status] += 1;
          if (result.goalAchieved) summary.achieved += 1;
        } catch (err) {
          summary.failed += 1;
          logger.error({ goalId: goal.id, err }, 'Goal gagal dihitung ulang');
          continue;
        }

        if (!afterCalculate) continue;
        try {
          summary.alertsCreated += await afterCalculate(goal, result, today);
        } catch (err) {
          summary.alertFailures += 1;
          logger.error({ goalId: goal.id, err }, 'Alert goal gagal dibuat');
        }
      }

      return summary;
    },
  };
}

function toResponse({ saved, plan, outlook, savingCapacity, goal, today }) {
  return {
    id: saved.id,
    goalId: goal.id,
    date: today,
    status: plan.status,
    reasons: plan.reasons,
    goalAchieved: plan.achieved,
    currency: goal.targetCurrency,
    dailyTarget: plan.dailyTarget.toFixed(2),
    daysRemaining: plan.daysRemaining,
    requiredAmountIdr: plan.requiredIdr.toFixed(2),
    collectedIdr: plan.collectedIdr.toFixed(2),
    remainingIdr: plan.remainingIdr.toFixed(2),
    savingCapacityPerDay: savingCapacity === null ? null : savingCapacity.toFixed(2),
    rate: {
      latest: outlook.latest.rate.toString(),
      latestDate: isoDate(outlook.latest.date),
      predicted: plan.predictedRate.toString(),
      // Positif = rupiah diprediksi melemah, dalam persen.
      changePercent: Number(plan.rateChange.times(100).toFixed(4)),
      // Kurs juga ditampilkan sebagai "IDR per 1 unit mata uang tujuan" supaya mudah dibaca.
      latestIdrPerUnit: new Prisma.Decimal(1).div(outlook.latest.rate).toFixed(2),
      predictedIdrPerUnit: new Prisma.Decimal(1).div(plan.predictedRate).toFixed(2),
    },
    forecast: {
      model: outlook.model,
      mape: outlook.mape,
      fallback: outlook.fallback,
      horizonDays: outlook.predictedRates.length,
      staleRateDays: daysBetween(isoDate(outlook.latest.date), today),
    },
  };
}
