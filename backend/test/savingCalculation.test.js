import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Prisma } from '@prisma/client';
import { createRateOutlookService, FORECAST_FAILURE_COOLDOWN_MS } from '../src/services/rateOutlookService.js';
import { createSavingCalculationService } from '../src/services/savingCalculationService.js';

const { Decimal } = Prisma;
const silentLogger = { warn() {}, error() {} };
const config = { exchangeRate: { baseCurrency: 'IDR' }, forecast: { serviceUrl: 'http://ml.test', historyDays: 180 } };

const rateRow = (date, rate) => ({ id: `rate-${date}`, date: new Date(`${date}T00:00:00Z`), rate: new Decimal(rate) });

function fakeRatePrisma(rowsByCurrency) {
  return { exchangeRate: { findMany: async ({ where }) => rowsByCurrency[where.targetCurrency] ?? [] } };
}

describe('rateOutlookService', () => {
  test('null kalau belum ada kurs untuk mata uang tersebut', async () => {
    const service = createRateOutlookService({ prisma: fakeRatePrisma({}), config, requestForecast: async () => assert.fail('tidak boleh dipanggil') });
    assert.equal(await service.get('SGD'), null);
  });

  test('mengirim histori urut lama → baru dan meng-cache prediksi per tanggal kurs', async () => {
    const calls = [];
    const prisma = fakeRatePrisma({ SGD: [rateRow('2027-01-02', '0.00008'), rateRow('2027-01-01', '0.000081')] });
    const service = createRateOutlookService({
      prisma,
      config,
      requestForecast: async (args) => {
        calls.push(args);
        return { model: 'linear_regression', predictions: [{ predicted_rate: 0.0000795 }], evaluation: { mape: 0.4 } };
      },
    });

    const first = await service.get('SGD');
    await service.get('SGD');

    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].series.map((point) => point.date), ['2027-01-01', '2027-01-02']);
    assert.equal(calls[0].horizon, 7);
    assert.equal(first.latest.id, 'rate-2027-01-02');
    assert.deepEqual(first.predictedRates.map(String), ['0.0000795']);
    assert.equal(first.fallback, false);
    assert.equal(first.mape, 0.4);
  });

  test('ml-service gagal → fallback ke kurs terakhir, tidak dipanggil ulang selama cooldown, dicoba lagi sesudahnya', async () => {
    let calls = 0;
    let healthy = false;
    let clock = 1_000_000;
    const service = createRateOutlookService({
      prisma: fakeRatePrisma({ SGD: [rateRow('2027-01-02', '0.00008')] }),
      config,
      logger: silentLogger,
      now: () => clock,
      requestForecast: async () => {
        calls += 1;
        if (!healthy) throw new Error('ECONNREFUSED');
        return { model: 'linear_regression', predictions: [{ predicted_rate: 0.0000795 }], evaluation: { mape: 0.4 } };
      },
    });

    const outlook = await service.get('SGD');
    clock += FORECAST_FAILURE_COOLDOWN_MS - 1;
    const duringCooldown = await service.get('SGD');

    assert.equal(outlook.fallback, true);
    assert.deepEqual(outlook.predictedRates, []);
    assert.equal(duringCooldown.fallback, true);
    assert.equal(calls, 1);

    // Lewat cooldown dan ml-service sudah pulih → prediksi asli dipakai lagi.
    healthy = true;
    clock += 1;
    const recovered = await service.get('SGD');
    assert.equal(recovered.fallback, false);
    assert.equal(calls, 2);
  });
});

// Prisma palsu minimal untuk savingCalculationService (tanpa transaksi & kalkulasi sebelumnya).
function fakeSavingPrisma(goals) {
  const calculations = [];
  return {
    calculations,
    goals,
    goal: {
      findMany: async () => goals.filter((goal) => goal.status === 'ACTIVE'),
      findFirst: async ({ where }) => goals.find((goal) => goal.id === where.id && goal.userId === where.userId) ?? null,
      update: async ({ where, data }) => Object.assign(goals.find((goal) => goal.id === where.id), data),
    },
    transaction: { groupBy: async () => [] },
    savingCalculation: {
      findMany: async () => [],
      upsert: async ({ where, create, update }) => {
        const existing = calculations.find((row) => row.goalId === where.goalId_date.goalId && +row.date === +where.goalId_date.date);
        if (existing) return Object.assign(existing, update);
        const row = { id: `calc-${calculations.length + 1}`, ...create };
        calculations.push(row);
        return row;
      },
    },
  };
}

const goal = (id, overrides = {}) => ({
  id,
  userId: 'user-a',
  targetCurrency: 'SGD',
  targetAmount: new Decimal('1000'),
  targetDate: new Date('2099-01-01T00:00:00Z'),
  status: 'ACTIVE',
  ...overrides,
});

const fixedOutlook = (byCurrency) => ({ get: async (currency) => byCurrency[currency] ?? null });
const sgdOutlook = { latest: rateRow('2027-01-02', '0.00008'), predictedRates: [], model: null, mape: null, fallback: true };

describe('savingCalculationService', () => {
  test('recalculateAllActive: satu goal gagal tidak menghentikan goal lain', async () => {
    const prisma = fakeSavingPrisma([goal('g1'), goal('g2', { targetCurrency: 'JPY' }), goal('g3', { status: 'CANCELLED' })]);
    const service = createSavingCalculationService({ prisma, config, rateOutlook: fixedOutlook({ SGD: sgdOutlook }), logger: silentLogger });

    const summary = await service.recalculateAllActive();

    assert.deepEqual(summary, { processed: 1, failed: 1, byStatus: { ON_TRACK: 1, AT_RISK: 0, DEFICIT: 0 }, achieved: 0 });
    assert.deepEqual(prisma.calculations.map((row) => row.goalId), ['g1']);
    assert.equal(prisma.calculations[0].rateId, 'rate-2027-01-02');
  });

  test('dijalankan dua kali di hari yang sama → tetap satu baris (upsert)', async () => {
    const prisma = fakeSavingPrisma([goal('g1')]);
    const service = createSavingCalculationService({ prisma, config, rateOutlook: fixedOutlook({ SGD: sgdOutlook }), logger: silentLogger });

    await service.recalculateAllActive();
    await service.recalculateAllActive();

    assert.equal(prisma.calculations.length, 1);
  });

  test('belum ada kurs → 503 RATES_UNAVAILABLE', async () => {
    const prisma = fakeSavingPrisma([goal('g1', { targetCurrency: 'JPY' })]);
    const service = createSavingCalculationService({ prisma, config, rateOutlook: fixedOutlook({}), logger: silentLogger });

    await assert.rejects(service.getForUser('user-a', 'g1'), { status: 503, code: 'RATES_UNAVAILABLE' });
  });

  test('goal dibatalkan → 409, goal user lain → 404', async () => {
    const prisma = fakeSavingPrisma([goal('g1', { status: 'CANCELLED' }), goal('g2', { userId: 'user-b' })]);
    const service = createSavingCalculationService({ prisma, config, rateOutlook: fixedOutlook({ SGD: sgdOutlook }), logger: silentLogger });

    await assert.rejects(service.getForUser('user-a', 'g1'), { status: 409, code: 'GOAL_CANCELLED' });
    await assert.rejects(service.getForUser('user-a', 'g2'), { status: 404 });
  });
});
