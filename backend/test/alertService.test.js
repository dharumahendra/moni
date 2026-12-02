import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Prisma } from '@prisma/client';
import { createAlertService } from '../src/services/alertService.js';

const TODAY = '2026-12-01';
const HIBURAN = { id: 'cat-hiburan', name: 'Hiburan', type: 'NON_ESSENTIAL' };
const KOS = { id: 'cat-kos', name: 'Sewa/Kos', type: 'ESSENTIAL' };

// Prisma palsu: `spending` = pengeluaran per kategori di jendela 30 hari terakhir.
function fakePrisma({ spending = [], existingTypes = [] } = {}) {
  const created = [];
  return {
    created,
    transaction: {
      async groupBy({ where }) {
        const isCurrentWindow = where.date.lte.toISOString().startsWith(TODAY);
        return isCurrentWindow ? spending.map(([category, amount]) => ({ categoryId: category.id, _sum: { amount: new Prisma.Decimal(amount) } })) : [];
      },
    },
    category: {
      async findMany() {
        return [HIBURAN, KOS];
      },
    },
    alert: {
      async findMany() {
        return existingTypes.map((type) => ({ type }));
      },
      async create({ data }) {
        created.push(data);
        return data;
      },
    },
  };
}

const calc = (overrides) => ({
  status: 'DEFICIT',
  reasons: [],
  goalAchieved: false,
  currency: 'AUD',
  dailyTarget: '300000',
  savingCapacityPerDay: '100000',
  requiredAmountIdr: '30000000',
  remainingIdr: '25000000',
  daysRemaining: 100,
  rate: { latest: '0.0001', predicted: '0.0001', changePercent: 0 },
  forecast: { horizonDays: 7 },
  ...overrides,
});
const goal = { id: 'goal-1', userId: 'user-1' };

describe('alertService.evaluateGoal (FR-10/FR-11)', () => {
  test('goal ON_TRACK atau sudah tercapai tidak membuat alert', async () => {
    const prisma = fakePrisma({ spending: [[HIBURAN, 500_000]] });
    const service = createAlertService({ prisma });

    assert.equal(await service.evaluateGoal(goal, calc({ status: 'ON_TRACK' }), TODAY), 0);
    assert.equal(await service.evaluateGoal(goal, calc({ goalAchieved: true }), TODAY), 0);
    assert.equal(prisma.created.length, 0);
  });

  test('tenggat lewat: pesan menyebut sisa dana', async () => {
    const prisma = fakePrisma({ spending: [[HIBURAN, 500_000]] });
    await createAlertService({ prisma }).evaluateGoal(goal, calc({ reasons: ['DEADLINE_PASSED'], daysRemaining: 0 }), TODAY);

    assert.equal(prisma.created.length, 1);
    assert.equal(prisma.created[0].type, 'DEFICIT_RISK');
    assert.match(prisma.created[0].message, /^Tenggat target sudah lewat dan dana masih kurang Rp25\.000\.000\./);
  });

  test('target harian melonjak, hanya pengeluaran esensial: tidak menyarankan memangkas kebutuhan pokok', async () => {
    const prisma = fakePrisma({ spending: [[KOS, 1_500_000]] });
    await createAlertService({ prisma }).evaluateGoal(goal, calc({ status: 'AT_RISK', reasons: ['DAILY_TARGET_JUMP'] }), TODAY);

    const [alert] = prisma.created;
    assert.equal(alert.type, 'DEFICIT_RISK');
    assert.match(alert.message, /^Target tabungan harian naik menjadi Rp300\.000, lebih dari 20% di atas rata-rata sebelumnya\./);
    assert.match(alert.message, /Belum ada pengeluaran non-esensial yang bisa dipangkas/);
    assert.deepEqual(alert.budgetRecommendations.create, []);
  });

  test('rekomendasi tersimpan sebagai budgetRecommendations dengan potongan per bulan', async () => {
    const prisma = fakePrisma({ spending: [[HIBURAN, 500_000]] });
    await createAlertService({ prisma }).evaluateGoal(goal, calc({ reasons: ['EXCEEDS_SAVING_CAPACITY'] }), TODAY);

    // Kekurangan (300.000 − 100.000) × 30 = 6 juta/bulan; Hiburan maksimal 40% = Rp200.000.
    assert.deepEqual(prisma.created[0].budgetRecommendations.create, [{ categoryId: HIBURAN.id, cutAmount: '200000' }]);
    assert.match(prisma.created[0].message, /Coba pangkas Hiburan Rp200\.000 per bulan\. Itu belum menutup seluruh kekurangan/);
  });

  test('jenis yang sudah dikirim hari ini tidak dibuat ulang, jenis lain tetap dibuat', async () => {
    const prisma = fakePrisma({ spending: [[HIBURAN, 500_000]], existingTypes: ['DEFICIT_RISK'] });
    const created = await createAlertService({ prisma }).evaluateGoal(
      goal,
      calc({ reasons: ['EXCEEDS_SAVING_CAPACITY', 'RATE_WEAKENING'], rate: { latest: '0.0001', predicted: '0.000098', changePercent: 2.04 } }),
      TODAY,
    );

    assert.equal(created, 1);
    assert.deepEqual(prisma.created.map((alert) => alert.type), ['RATE_WEAKENING']);
    assert.match(prisma.created[0].message, /^Rupiah diprediksi melemah 2,04% terhadap AUD dalam 7 hari ke depan\./);
  });

  test('messageWriter: pesan ditulis ulang dengan konteks goal, rekomendasi tetap dari perhitungan', async () => {
    const prisma = fakePrisma({ spending: [[HIBURAN, 500_000], [KOS, 1_500_000]] });
    const inputs = [];
    const messageWriter = {
      async rewrite(input) {
        inputs.push(input);
        return { message: 'Pesan dari LLM', source: 'llm' };
      },
    };
    await createAlertService({ prisma, messageWriter }).evaluateGoal(
      { ...goal, destinationCountry: 'Australia' },
      calc({ reasons: ['EXCEEDS_SAVING_CAPACITY'], collectedIdr: '5000000' }),
      TODAY,
    );

    assert.equal(prisma.created[0].message, 'Pesan dari LLM');
    assert.deepEqual(prisma.created[0].budgetRecommendations.create, [{ categoryId: HIBURAN.id, cutAmount: '200000' }]);
    const [{ type, message, context }] = inputs;
    assert.equal(type, 'DEFICIT_RISK');
    assert.match(message, /^Target tabungan harian Rp300\.000 melebihi/);
    assert.deepEqual(context, {
      destination: 'Australia',
      currency: 'AUD',
      daysRemaining: 100,
      progressPercent: '16,67',
      remaining: 'Rp25.000.000',
      dailyTarget: 'Rp300.000',
      // Kategori esensial (Sewa/Kos) tidak ikut dikirim sebagai kandidat pemangkasan.
      nonEssentialSpending: [{ categoryName: 'Hiburan', amount: 'Rp500.000' }],
      cuts: [{ categoryName: 'Hiburan', amount: 'Rp200.000' }],
    });
  });

  test('messageWriter: tanpa collectedIdr, progres tidak dikirim', async () => {
    const prisma = fakePrisma({ spending: [[HIBURAN, 500_000]] });
    const inputs = [];
    const messageWriter = { rewrite: async (input) => (inputs.push(input), { message: input.message, source: 'template' }) };
    await createAlertService({ prisma, messageWriter }).evaluateGoal(goal, calc({ reasons: ['DEADLINE_PASSED'], requiredAmountIdr: '0' }), TODAY);

    assert.equal(inputs[0].context.progressPercent, undefined);
    assert.equal(inputs[0].context.destination, null);
    assert.match(prisma.created[0].message, /^Tenggat target sudah lewat/);
  });
});
