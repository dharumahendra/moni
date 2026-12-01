import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { averageSavingCapacity, calculateSavingPlan, daysBetween } from '../src/domain/sinkingFund.js';

// Skenario dasar: goal AUD 10.000, kurs 1 IDR = 0.0001 AUD (Rp10.000/AUD) → butuh Rp100 jt.
const base = {
  targetAmount: '10000',
  latestRate: '0.0001',
  predictedRates: [],
  collected: '0',
  today: '2027-01-01',
  targetDate: '2027-04-11', // 100 hari lagi
};
const plan = (overrides) => calculateSavingPlan({ ...base, ...overrides });
const str = (decimal) => decimal.toString();

describe('calculateSavingPlan (FR-07)', () => {
  test('tanpa transaksi dan kurs stabil → ON_TRACK, target = kebutuhan / hari tersisa', () => {
    const result = plan();

    assert.equal(str(result.requiredIdr), '100000000');
    assert.equal(result.daysRemaining, 100);
    assert.equal(str(result.dailyTarget), '1000000');
    assert.equal(result.status, 'ON_TRACK');
    assert.deepEqual(result.reasons, []);
  });

  test('tabungan terkumpul mengurangi sisa kebutuhan', () => {
    const result = plan({ collected: '40000000' });

    assert.equal(str(result.remainingIdr), '60000000');
    assert.equal(str(result.dailyTarget), '600000');
  });

  test('kurs diprediksi melemah > 1% → AT_RISK + target naik memakai kurs terburuk', () => {
    // 0.0000980 → Rp10.204,08/AUD (melemah ~2,04%). Prediksi lain lebih ringan, diabaikan.
    const result = plan({ predictedRates: ['0.0000995', '0.0000980', '0.0000990'] });

    assert.equal(str(result.predictedRate), '0.000098');
    assert.equal(result.status, 'AT_RISK');
    assert.deepEqual(result.reasons, ['RATE_WEAKENING']);
    assert.equal(str(result.requiredIdr), '102040816.33');
    assert.equal(str(result.dailyTarget), '1020408.17');
  });

  test('pelemahan kurs ≤ 1% tidak mengubah status', () => {
    const result = plan({ predictedRates: ['0.0000995'] });

    assert.equal(result.status, 'ON_TRACK');
    assert.ok(result.rateChange.greaterThan(0));
  });

  test('kurs diprediksi menguat → tetap pakai kurs aktual (pesimistis)', () => {
    const result = plan({ predictedRates: ['0.000105', '0.00011'] });

    assert.equal(str(result.predictedRate), '0.0001');
    assert.equal(str(result.dailyTarget), '1000000');
    assert.equal(str(result.rateChange), '0');
  });

  test('prediksi non-positif (anomali model) diabaikan', () => {
    assert.equal(str(plan({ predictedRates: ['0', '-0.0001'] }).predictedRate), '0.0001');
  });

  test('goal sudah tercapai → ACHIEVED, target harian 0', () => {
    const result = plan({ collected: '100000000.01' });

    assert.equal(result.achieved, true);
    assert.equal(str(result.dailyTarget), '0');
    assert.equal(str(result.remainingIdr), '0');
    assert.equal(result.status, 'ON_TRACK');
    assert.deepEqual(result.reasons, ['GOAL_ACHIEVED']);
  });

  test('hariTersisa = 1 → seluruh sisa jadi target hari ini', () => {
    const result = plan({ collected: '99000000', targetDate: '2027-01-02' });

    assert.equal(result.daysRemaining, 1);
    assert.equal(str(result.dailyTarget), '1000000');
    assert.equal(result.status, 'ON_TRACK');
  });

  test('hariTersisa = 0 dan dana kurang → DEFICIT (DEADLINE_PASSED)', () => {
    const result = plan({ collected: '99000000', targetDate: '2027-01-01' });

    assert.equal(result.daysRemaining, 0);
    assert.equal(str(result.dailyTarget), '1000000');
    assert.equal(result.status, 'DEFICIT');
    assert.deepEqual(result.reasons, ['DEADLINE_PASSED']);
  });

  test('tenggat sudah lewat → DEFICIT, tanpa pembagian dengan hari negatif', () => {
    const result = plan({ targetDate: '2026-12-25' });

    assert.equal(result.daysRemaining, -7);
    assert.equal(str(result.dailyTarget), '100000000');
    assert.equal(result.status, 'DEFICIT');
  });

  test('target harian melebihi kapasitas menabung → DEFICIT', () => {
    const result = plan({ savingCapacity: '750000' });

    assert.equal(result.status, 'DEFICIT');
    assert.deepEqual(result.reasons, ['EXCEEDS_SAVING_CAPACITY']);
  });

  test('kapasitas menabung cukup → tetap ON_TRACK', () => {
    assert.equal(plan({ savingCapacity: '1500000' }).status, 'ON_TRACK');
  });

  test('DEFICIT lebih parah dari AT_RISK, semua alasan tetap dilaporkan', () => {
    const result = plan({ savingCapacity: '100000', predictedRates: ['0.000098'] });

    assert.equal(result.status, 'DEFICIT');
    assert.deepEqual(result.reasons, ['EXCEEDS_SAVING_CAPACITY', 'RATE_WEAKENING']);
  });

  test('target harian melonjak > 20% dari rata-rata sebelumnya → AT_RISK', () => {
    assert.equal(plan({ baselineDailyTarget: '800000' }).status, 'AT_RISK');
    assert.deepEqual(plan({ baselineDailyTarget: '800000' }).reasons, ['DAILY_TARGET_JUMP']);
    // Batas: 1,2 × 850.000 = 1.020.000 > 1.000.000 → masih aman.
    assert.equal(plan({ baselineDailyTarget: '850000' }).status, 'ON_TRACK');
  });

  test('transaksi hanya pengeluaran (saldo negatif) dianggap belum menabung', () => {
    const result = plan({ collected: '-2500000' });

    assert.equal(str(result.collectedIdr), '0');
    assert.equal(str(result.remainingIdr), '100000000');
  });

  test('pembulatan ke atas 2 desimal supaya target tidak kurang sepeser pun', () => {
    // 100.000.000 / 3 hari = 33.333.333,333... → 33.333.333,34
    const result = plan({ targetDate: '2027-01-04' });

    assert.equal(str(result.dailyTarget), '33333333.34');
  });

  test('kurs 0 ditolak', () => {
    assert.throws(() => plan({ latestRate: '0' }), RangeError);
  });

  test('presisi Decimal: kurs USD 1/16.300 tidak kehilangan digit', () => {
    const result = plan({ targetAmount: '5000', latestRate: '0.000061349693' });

    assert.equal(str(result.requiredIdr), '81500000.34');
  });
});

describe('averageSavingCapacity', () => {
  test('rata-rata (income − expense) per hari sejak transaksi pertama dalam jendela', () => {
    const capacity = averageSavingCapacity({ income: '9000000', expense: '6000000', firstDate: '2027-01-01', today: '2027-01-30', windowDays: 90 });
    assert.equal(capacity.toString(), '100000');
  });

  test('dibatasi panjang jendela', () => {
    const capacity = averageSavingCapacity({ income: '9000000', expense: '0', firstDate: '2025-01-01', today: '2027-01-30', windowDays: 90 });
    assert.equal(capacity.toString(), '100000');
  });

  test('belum ada pemasukan → null (tidak diketahui)', () => {
    assert.equal(averageSavingCapacity({ income: '0', expense: '500000', firstDate: '2027-01-01', today: '2027-01-30', windowDays: 90 }), null);
    assert.equal(averageSavingCapacity({ income: '0', expense: '0', firstDate: null, today: '2027-01-30', windowDays: 90 }), null);
  });
});

test('daysBetween menghitung hari kalender', () => {
  assert.equal(daysBetween('2027-01-01', '2027-03-01'), 59);
  assert.equal(daysBetween('2027-01-02', '2027-01-01'), -1);
});
