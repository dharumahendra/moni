import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import { describe, test } from 'node:test';
import { HttpError } from '../src/lib/errors.js';
import { createDashboardService } from '../src/services/dashboardService.js';

const D = (value) => new Prisma.Decimal(value);

const baseGoal = {
  id: 'goal-1',
  userId: 'user-a',
  destinationCountry: 'Australia',
  targetCurrency: 'AUD',
  targetDate: new Date('2027-12-31T00:00:00Z'),
  targetAmount: D('15000'),
  status: 'ACTIVE',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

const calculation = (overrides = {}) => ({
  status: 'AT_RISK',
  reasons: ['RATE_WEAKENING'],
  goalAchieved: false,
  currency: 'AUD',
  dailyTarget: '250000.00',
  daysRemaining: 395,
  requiredAmountIdr: '160000000.00',
  collectedIdr: '40000000.00',
  remainingIdr: '120000000.00',
  savingCapacityPerDay: '200000.00',
  rate: {
    latest: '0.000095000000',
    latestDate: '2026-11-30',
    predicted: '0.000094000000',
    changePercent: 1.0638,
    latestIdrPerUnit: '10526.32',
    predictedIdrPerUnit: '10638.30',
  },
  forecast: { model: 'linear_regression', mape: 0.8, fallback: false, horizonDays: 7, staleRateDays: 1 },
  ...overrides,
});

function setup({ goal = baseGoal, calc = calculation(), alerts = [], transactions = [] } = {}) {
  const calls = { transactionQuery: null, alertQuery: null };
  const prisma = {
    goal: { findFirst: async ({ where }) => (where.id === goal.id && where.userId === goal.userId ? { ...goal } : null) },
    transaction: {
      findMany: async (query) => {
        calls.transactionQuery = query;
        return transactions;
      },
    },
    alert: {
      findMany: async (query) => {
        calls.alertQuery = query;
        return alerts;
      },
    },
  };
  const savingCalculation = {
    calculateForGoal: async () => {
      if (calc instanceof Error) throw calc;
      return calc;
    },
  };
  return { service: createDashboardService({ prisma, config: {}, savingCalculation }), calls };
}

describe('dashboardService.getForUser (FR-08)', () => {
  test('menggabungkan goal, progress, target harian, kurs, prediksi, transaksi terbaru, dan alert aktif', async () => {
    const { service, calls } = setup({
      transactions: [
        {
          id: 'trx-1',
          date: new Date('2026-11-30T00:00:00Z'),
          amount: D('25000'),
          type: 'EXPENSE',
          categoryId: 'cat-1',
          category: { id: 'cat-1', name: 'Transportasi', type: 'ESSENTIAL' },
          description: 'GOJEK',
          source: 'CSV',
          csvUploadId: 'up-1',
          createdAt: new Date(),
        },
      ],
      alerts: [
        {
          id: 'alert-1',
          type: 'RATE_WEAKENING',
          message: 'Rupiah melemah',
          date: new Date('2026-11-30T00:00:00Z'),
          isRead: false,
          budgetRecommendations: [{ id: 'rec-1', categoryId: 'cat-2', category: { name: 'Hiburan', type: 'NON_ESSENTIAL' }, cutAmount: D('150000') }],
        },
      ],
    });

    const dashboard = await service.getForUser('user-a', 'goal-1');

    assert.equal(dashboard.goal.id, 'goal-1');
    assert.equal(dashboard.goal.targetAmount, '15000');
    assert.equal(dashboard.status, 'AT_RISK');
    assert.deepEqual(dashboard.progress, { collectedIdr: '40000000.00', targetIdr: '160000000.00', remainingIdr: '120000000.00', percentage: 25 });
    assert.equal(dashboard.dailyTarget, '250000.00');
    assert.equal(dashboard.daysRemaining, 395);
    assert.deepEqual(dashboard.latestRate, { currency: 'AUD', date: '2026-11-30', rate: '0.000095000000', idrPerUnit: '10526.32', staleDays: 1 });
    assert.equal(dashboard.ratePrediction.idrPerUnit, '10638.30');
    assert.equal(dashboard.ratePrediction.fallback, false);
    assert.equal(dashboard.recentTransactions[0].category.name, 'Transportasi');
    assert.deepEqual(dashboard.activeAlerts[0].recommendations, [
      { id: 'rec-1', categoryId: 'cat-2', categoryName: 'Hiburan', categoryType: 'NON_ESSENTIAL', cutAmount: '150000' },
    ]);
    assert.deepEqual(dashboard.warnings, []);

    // Hanya transaksi milik user, 5 terbaru; hanya alert goal ini yang belum dibaca.
    assert.deepEqual(calls.transactionQuery.where, { userId: 'user-a' });
    assert.equal(calls.transactionQuery.take, 5);
    assert.deepEqual(calls.alertQuery.where, { goalId: 'goal-1', isRead: false });
  });

  test('goal milik user lain → 404', async () => {
    const { service } = setup();
    await assert.rejects(service.getForUser('user-b', 'goal-1'), (err) => err.status === 404);
  });

  test('persentase dibatasi 0–100 (saldo negatif / melebihi target)', async () => {
    const negative = await setup({ calc: calculation({ collectedIdr: '-500000.00' }) }).service.getForUser('user-a', 'goal-1');
    const over = await setup({ calc: calculation({ collectedIdr: '999999999.00', goalAchieved: true }) }).service.getForUser('user-a', 'goal-1');

    assert.equal(negative.progress.percentage, 0);
    assert.equal(over.progress.percentage, 100);
    // Kalkulasi baru saja menandai goal tercapai: dashboard langsung menampilkan status baru.
    assert.equal(over.goal.status, 'ACHIEVED');
  });

  test('kurs belum tersedia → dashboard tetap dirender dengan warning, bagian kalkulasi null', async () => {
    const { service } = setup({ calc: new HttpError(503, 'RATES_UNAVAILABLE', 'Belum ada data kurs AUD') });

    const dashboard = await service.getForUser('user-a', 'goal-1');

    assert.equal(dashboard.goal.id, 'goal-1');
    assert.equal(dashboard.progress, null);
    assert.equal(dashboard.latestRate, null);
    assert.deepEqual(dashboard.recentTransactions, []);
    assert.deepEqual(dashboard.warnings.map((w) => w.code), ['RATES_UNAVAILABLE']);
  });

  test('goal dibatalkan → tidak dihitung, warning GOAL_CANCELLED', async () => {
    const { service } = setup({ goal: { ...baseGoal, status: 'CANCELLED' }, calc: new Error('tidak boleh dipanggil') });

    const dashboard = await service.getForUser('user-a', 'goal-1');

    assert.equal(dashboard.status, null);
    assert.deepEqual(dashboard.warnings.map((w) => w.code), ['GOAL_CANCELLED']);
  });

  test('error lain dari kalkulasi tetap diteruskan (jadi 500, tidak disembunyikan)', async () => {
    const { service } = setup({ calc: new Error('database putus') });
    await assert.rejects(service.getForUser('user-a', 'goal-1'), /database putus/);
  });
});
