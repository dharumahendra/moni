import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { detectOverspending, monthlyShortfall, recommendCuts } from '../src/domain/spendingAnalysis.js';

const item = (categoryId, categoryType, amount) => ({ categoryId, categoryName: categoryId, categoryType, amount: String(amount) });

describe('monthlyShortfall', () => {
  test('selisih target harian dengan kemampuan menabung × 30 hari', () => {
    const value = monthlyShortfall({ dailyTarget: '150000', savingCapacity: '100000', requiredIdr: '1000000', latestRate: '1', predictedRate: '1', daysRemaining: 10 });
    assert.equal(value.toString(), '1500000');
  });

  test('kemampuan menabung belum diketahui → seluruh target harian', () => {
    const value = monthlyShortfall({ dailyTarget: '20000', savingCapacity: null, requiredIdr: '1000000', latestRate: '1', predictedRate: '1', daysRemaining: 10 });
    assert.equal(value.toString(), '600000');
  });

  test('kapasitas cukup tapi rupiah melemah → tambahan kebutuhan akibat kurs, dibagi rata ke sisa hari', () => {
    // Kebutuhan 20.200.000 dengan kurs prediksi, 20.000.000 dengan kurs aktual → +200.000 / 100 hari.
    const value = monthlyShortfall({
      dailyTarget: '100000',
      savingCapacity: '500000',
      requiredIdr: '20200000',
      latestRate: '0.00005',
      predictedRate: '0.0000495049504950495',
      daysRemaining: 100,
    });
    assert.equal(value.toDecimalPlaces(0).toString(), '60000');
  });
});

describe('recommendCuts', () => {
  const spending = [
    item('makan-di-luar', 'NON_ESSENTIAL', 1_000_000),
    item('hiburan', 'NON_ESSENTIAL', 400_000),
    item('sewa', 'ESSENTIAL', 2_000_000),
    item('kopi', 'NON_ESSENTIAL', 20_000),
  ];

  test('kategori non-esensial terbesar dulu, cukup sampai kekurangan tertutup, dibulatkan ke Rp1.000', () => {
    const { recommendations, uncovered } = recommendCuts({ spending, shortfall: '250300' });

    assert.deepEqual(
      recommendations.map((rec) => [rec.categoryId, rec.cutAmount.toString(), rec.cutPercent]),
      [['makan-di-luar', '251000', 25.1]],
    );
    assert.equal(uncovered.toString(), '0');
  });

  test('maksimal 40% per kategori; esensial tidak disentuh; potongan < Rp10.000 tidak disarankan', () => {
    const { recommendations, covered, uncovered } = recommendCuts({ spending, shortfall: '1000000' });

    assert.deepEqual(
      recommendations.map((rec) => [rec.categoryId, rec.cutAmount.toString()]),
      [
        ['makan-di-luar', '400000'],
        ['hiburan', '160000'],
      ],
    );
    assert.equal(covered.toString(), '560000');
    assert.equal(uncovered.toString(), '440000');
  });

  test('tidak ada pengeluaran non-esensial → tidak ada rekomendasi, seluruh kekurangan tersisa', () => {
    const result = recommendCuts({ spending: [item('sewa', 'ESSENTIAL', 2_000_000)], shortfall: '100000' });
    assert.deepEqual(result.recommendations, []);
    assert.equal(result.uncovered.toString(), '100000');
  });
});

describe('detectOverspending', () => {
  test('naik > 20% dan minimal Rp50.000 → disarankan kembali ke level sebelumnya (maks. 40%)', () => {
    const result = detectOverspending({
      current: [item('hiburan', 'NON_ESSENTIAL', 600_000), item('kopi', 'NON_ESSENTIAL', 130_000), item('sewa', 'ESSENTIAL', 3_000_000)],
      previous: [item('hiburan', 'NON_ESSENTIAL', 300_000), item('kopi', 'NON_ESSENTIAL', 100_000), item('sewa', 'ESSENTIAL', 1_000_000)],
    });

    // Hiburan +300.000 (+100%) → potong 240.000 (batas 40%); kopi hanya +30.000 → diabaikan; sewa esensial.
    assert.deepEqual(
      result.map((rec) => [rec.categoryId, rec.increasePercent, rec.cutAmount.toString()]),
      [['hiburan', 100, '240000']],
    );
  });

  test('kategori yang baru muncul (tanpa histori) tidak dianggap lonjakan', () => {
    const result = detectOverspending({ current: [item('hiburan', 'NON_ESSENTIAL', 600_000)], previous: [] });
    assert.deepEqual(result, []);
  });
});
