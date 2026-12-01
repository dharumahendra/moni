import { Prisma } from '@prisma/client';

// FR-11: analisis histori pengeluaran & rekomendasi pemangkasan. Modul murni (tanpa DB);
// pengambilan data ada di services/alertService.js. Semua nominal IDR, aritmatika Decimal.
const { Decimal } = Prisma;

export const SPENDING_RULES = {
  // Jendela analisis: pengeluaran 30 hari terakhir dianggap pengeluaran "per bulan".
  windowDays: 30,
  // Potongan maksimal per kategori. Lebih dari ini tidak realistis untuk disarankan.
  maxCutRatio: new Decimal('0.4'),
  // Potongan di bawah ini tidak layak disarankan (terlalu kecil untuk dirasakan).
  minCut: new Decimal(10_000),
  // Potongan dibulatkan ke kelipatan ini supaya mudah diingat (Rp150.000, bukan Rp147.318,52).
  roundTo: new Decimal(1_000),
  // OVERSPENDING: kategori non-esensial naik > 20% dibanding 30 hari sebelumnya...
  overspendingIncrease: new Decimal('0.2'),
  // ...dan kenaikannya minimal sebesar ini (kenaikan Rp5.000 → Rp7.000 tidak perlu alert).
  overspendingMinDelta: new Decimal(50_000),
};

const toDecimal = (value) => (value instanceof Decimal ? value : new Decimal(value.toString()));
const ceilTo = (value, step) => value.div(step).ceil().times(step);
const floorTo = (value, step) => value.div(step).floor().times(step);
const DAYS_PER_MONTH = 30;

/**
 * Kekurangan dana per bulan (IDR) yang perlu ditutup lewat pemangkasan. Diambil yang terbesar dari:
 * - selisih target harian dengan kemampuan menabung (kalau kemampuan belum diketahui, seluruh
 *   target harian), dan
 * - tambahan kebutuhan akibat rupiah melemah (kebutuhan dengan kurs prediksi − dengan kurs
 *   aktual), dibagi rata ke sisa hari.
 */
export function monthlyShortfall({ dailyTarget, savingCapacity, requiredIdr, latestRate, predictedRate, daysRemaining }) {
  const daily = toDecimal(dailyTarget);
  const capacityGap = savingCapacity === null || savingCapacity === undefined ? daily : Decimal.max(daily.minus(toDecimal(savingCapacity)), 0);

  // Kebutuhan dengan kurs aktual = requiredIdr × prediksi ÷ aktual (kurs = mata uang tujuan per 1 IDR).
  const required = toDecimal(requiredIdr);
  const requiredAtLatest = required.times(toDecimal(predictedRate)).div(toDecimal(latestRate));
  const rateExtraPerDay = Decimal.max(required.minus(requiredAtLatest), 0).div(Math.max(daysRemaining, 1));

  return Decimal.max(capacityGap, rateExtraPerDay).times(DAYS_PER_MONTH).toDecimalPlaces(2, Decimal.ROUND_UP);
}

/**
 * Rekomendasi pemangkasan untuk menutup `shortfall` (IDR per bulan).
 * Kategori NON_ESSENTIAL diurutkan dari pengeluaran terbesar, masing-masing dipotong maksimal
 * 40% sampai kekurangan tertutup. Kategori esensial dan transaksi tanpa kategori tidak disentuh.
 *
 * @param {object} input
 * @param {Array<{categoryId, categoryName, categoryType, amount}>} input.spending  Pengeluaran per kategori 30 hari terakhir.
 * @param {Decimal|string|number} input.shortfall  Kekurangan per bulan.
 */
export function recommendCuts({ spending, shortfall }) {
  const target = toDecimal(shortfall);
  let remaining = target;
  const recommendations = [];

  const candidates = spending
    .filter((item) => item.categoryType === 'NON_ESSENTIAL' && toDecimal(item.amount).greaterThan(0))
    .sort((a, b) => toDecimal(b.amount).comparedTo(toDecimal(a.amount)));

  for (const item of candidates) {
    if (!remaining.greaterThan(0)) break;
    const monthlySpend = toDecimal(item.amount);
    const cap = floorTo(monthlySpend.times(SPENDING_RULES.maxCutRatio), SPENDING_RULES.roundTo);
    if (cap.lessThan(SPENDING_RULES.minCut)) continue;

    const cut = Decimal.min(cap, Decimal.max(ceilTo(remaining, SPENDING_RULES.roundTo), SPENDING_RULES.minCut));
    recommendations.push({
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      monthlySpend: monthlySpend.toFixed(2),
      cutAmount: cut,
      cutPercent: Number(cut.div(monthlySpend).times(100).toFixed(1)),
    });
    remaining = remaining.minus(cut);
  }

  const covered = recommendations.reduce((sum, rec) => sum.plus(rec.cutAmount), new Decimal(0));
  return {
    recommendations,
    shortfall: target,
    covered: Decimal.min(covered, target),
    uncovered: Decimal.max(target.minus(covered), 0),
  };
}

/**
 * Kategori non-esensial yang pengeluarannya melonjak dibanding periode sebelumnya.
 * Rekomendasinya: kembalikan ke level periode sebelumnya (tetap maksimal 40%).
 */
export function detectOverspending({ current, previous }) {
  const previousById = new Map(previous.map((item) => [item.categoryId, toDecimal(item.amount)]));

  return current
    .filter((item) => item.categoryType === 'NON_ESSENTIAL')
    .map((item) => {
      const now = toDecimal(item.amount);
      const before = previousById.get(item.categoryId) ?? new Decimal(0);
      return { ...item, now, before, delta: now.minus(before) };
    })
    .filter(
      ({ now, before, delta }) =>
        before.greaterThan(0) &&
        now.greaterThan(before.times(SPENDING_RULES.overspendingIncrease.plus(1))) &&
        delta.greaterThanOrEqualTo(SPENDING_RULES.overspendingMinDelta),
    )
    .sort((a, b) => b.delta.comparedTo(a.delta))
    .map(({ categoryId, categoryName, now, before, delta }) => {
      const cap = floorTo(now.times(SPENDING_RULES.maxCutRatio), SPENDING_RULES.roundTo);
      const cut = Decimal.min(ceilTo(delta, SPENDING_RULES.roundTo), cap);
      return {
        categoryId,
        categoryName,
        monthlySpend: now.toFixed(2),
        previousSpend: before.toFixed(2),
        increasePercent: Number(delta.div(before).times(100).toFixed(1)),
        cutAmount: cut,
        cutPercent: Number(cut.div(now).times(100).toFixed(1)),
      };
    });
}
