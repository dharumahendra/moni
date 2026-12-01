import { Prisma } from '@prisma/client';
import { HttpError } from '../lib/errors.js';
import { findOwnedOrThrow } from '../lib/ownership.js';
import { toGoalResponse } from './goalService.js';
import { createSavingCalculationService } from './savingCalculationService.js';
import { toTransactionResponse } from './transactionService.js';

export const RECENT_TRANSACTIONS = 5;
export const ACTIVE_ALERTS = 10;

// FR-08: satu response untuk seluruh halaman dashboard (PRD 13), supaya frontend cukup satu
// request. Murni komposisi: kalkulasi FR-07 (agregasi saldo di DB lewat groupBy), transaksi
// terbaru, dan alert yang belum dibaca, semuanya diambil paralel.
export function createDashboardService({ prisma, config, savingCalculation }) {
  const calculator = savingCalculation ?? createSavingCalculationService({ prisma, config });

  // Dashboard tetap harus bisa dirender walau kalkulasi tidak tersedia (goal dibatalkan,
  // kurs belum pernah ditarik): bagian kalkulasi jadi null dan alasannya ada di `warnings`.
  async function calculate(goal) {
    if (goal.status === 'CANCELLED') {
      return { calculation: null, warning: { code: 'GOAL_CANCELLED', message: 'Target sudah dibatalkan, target harian tidak dihitung lagi' } };
    }
    try {
      return { calculation: await calculator.calculateForGoal(goal), warning: null };
    } catch (err) {
      if (err instanceof HttpError && err.code === 'RATES_UNAVAILABLE') {
        return { calculation: null, warning: { code: err.code, message: err.message } };
      }
      throw err;
    }
  }

  return {
    async getForUser(userId, goalId) {
      const goal = await findOwnedOrThrow(prisma.goal, { id: goalId, userId, resource: 'Target' });

      const [{ calculation, warning }, recentTransactions, activeAlerts] = await Promise.all([
        calculate(goal),
        prisma.transaction.findMany({
          where: { userId },
          include: { category: true },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: RECENT_TRANSACTIONS,
        }),
        prisma.alert.findMany({
          where: { goalId: goal.id, isRead: false },
          include: { budgetRecommendations: { include: { category: true } } },
          orderBy: { date: 'desc' },
          take: ACTIVE_ALERTS,
        }),
      ]);

      // Kalkulasi bisa mengubah goal jadi ACHIEVED; tampilkan status terbarunya.
      const currentGoal = calculation?.goalAchieved && goal.status === 'ACTIVE' ? { ...goal, status: 'ACHIEVED' } : goal;

      return {
        goal: toGoalResponse(currentGoal),
        ...toCalculationSection(calculation),
        recentTransactions: recentTransactions.map(toTransactionResponse),
        activeAlerts: activeAlerts.map(toAlertResponse),
        warnings: warning ? [warning] : [],
      };
    },
  };
}

function toCalculationSection(calc) {
  if (!calc) {
    return { status: null, reasons: [], progress: null, dailyTarget: null, daysRemaining: null, savingCapacityPerDay: null, latestRate: null, ratePrediction: null };
  }

  const required = new Prisma.Decimal(calc.requiredAmountIdr);
  const collected = new Prisma.Decimal(calc.collectedIdr);
  // Persentase dibatasi 0–100: saldo negatif atau lebih dari target tidak membuat progress bar aneh.
  const percentage = required.lessThanOrEqualTo(0)
    ? 100
    : Math.min(100, Math.max(0, Number(collected.div(required).times(100).toFixed(2))));

  return {
    status: calc.status,
    reasons: calc.reasons,
    progress: {
      collectedIdr: calc.collectedIdr,
      targetIdr: calc.requiredAmountIdr,
      remainingIdr: calc.remainingIdr,
      percentage,
    },
    dailyTarget: calc.dailyTarget,
    daysRemaining: calc.daysRemaining,
    savingCapacityPerDay: calc.savingCapacityPerDay,
    latestRate: {
      currency: calc.currency,
      date: calc.rate.latestDate,
      rate: calc.rate.latest,
      idrPerUnit: calc.rate.latestIdrPerUnit,
      staleDays: calc.forecast.staleRateDays,
    },
    ratePrediction: {
      rate: calc.rate.predicted,
      idrPerUnit: calc.rate.predictedIdrPerUnit,
      changePercent: calc.rate.changePercent,
      horizonDays: calc.forecast.horizonDays,
      model: calc.forecast.model,
      mape: calc.forecast.mape,
      fallback: calc.forecast.fallback,
    },
  };
}

function toAlertResponse(alert) {
  return {
    id: alert.id,
    type: alert.type,
    message: alert.message,
    date: alert.date,
    isRead: alert.isRead,
    recommendations: (alert.budgetRecommendations ?? []).map((rec) => ({
      categoryId: rec.categoryId,
      categoryName: rec.category?.name ?? null,
      cutAmount: rec.cutAmount.toString(),
    })),
  };
}
