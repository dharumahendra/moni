import { Prisma } from '@prisma/client';

// FR-07: inti kalkulasi sinking fund. Modul murni (tanpa DB/HTTP) supaya mudah diuji;
// pengambilan data & penyimpanan ada di services/savingCalculationService.js.
// Semua aritmatika uang memakai Decimal -- tidak ada float.
const { Decimal } = Prisma;

export const SAVING_THRESHOLDS = {
  // Rupiah diprediksi melemah lebih dari 1% dibanding kurs aktual terbaru → AT_RISK.
  // Ini juga definisi "perubahan kurs signifikan" (FR-07) dan pemicu alert FR-10.
  significantRateChange: new Decimal('0.01'),
  // Target harian naik lebih dari 20% dari rata-rata kalkulasi sebelumnya → AT_RISK.
  dailyTargetJump: new Decimal('0.2'),
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Selisih hari kalender antara dua tanggal 'YYYY-MM-DD' (b − a).
export function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

const toDecimal = (value) => (value instanceof Decimal ? value : new Decimal(value.toString()));
const money = (value) => value.toDecimalPlaces(2, Decimal.ROUND_UP);

/**
 * Hitung target tabungan harian untuk satu goal.
 *
 * Kurs mengikuti tabel exchange_rates: "mata uang tujuan per 1 IDR" (mis. AUD ≈ 0.0000952),
 * jadi kebutuhan dalam IDR = targetAmount / kurs.
 *
 * @param {object} input
 * @param {Decimal|string|number} input.targetAmount  Nominal goal dalam mata uang tujuan.
 * @param {Decimal|string|number} input.latestRate    Kurs aktual terbaru.
 * @param {Array<Decimal|string|number>} [input.predictedRates]  Prediksi kurs dari ml-service (FR-06).
 * @param {Decimal|string|number} input.collected     Tabungan terkumpul (IDR) = Σ income − Σ expense.
 * @param {string} input.today        'YYYY-MM-DD' (WIB).
 * @param {string} input.targetDate   'YYYY-MM-DD'.
 * @param {Decimal|string|number|null} [input.savingCapacity]  Rata-rata kemampuan menabung per hari (IDR); null = belum diketahui.
 * @param {Decimal|string|number|null} [input.baselineDailyTarget]  Rata-rata target harian sebelumnya; null = belum ada.
 */
export function calculateSavingPlan({
  targetAmount,
  latestRate,
  predictedRates = [],
  collected,
  today,
  targetDate,
  savingCapacity = null,
  baselineDailyTarget = null,
}) {
  const latest = toDecimal(latestRate);
  if (!latest.greaterThan(0)) throw new RangeError('latestRate harus lebih dari 0');

  // Pesimistis: pakai kurs terburuk (nilai terkecil = rupiah paling lemah) antara kurs aktual
  // dan seluruh prediksi. Prediksi rupiah menguat tidak dipakai untuk menurunkan target,
  // supaya pengguna tidak kekurangan dana kalau prediksinya meleset.
  const usablePredictions = predictedRates.map(toDecimal).filter((rate) => rate.greaterThan(0));
  const predictedRate = Decimal.min(latest, ...usablePredictions);

  // Positif = rupiah diprediksi melemah (biaya IDR naik), mis. 0.015 = +1,5%.
  const rateChange = latest.div(predictedRate).minus(1);

  const requiredIdr = money(toDecimal(targetAmount).div(predictedRate));
  // Saldo negatif (pengeluaran > pemasukan tercatat) dianggap belum menabung, bukan utang.
  const collectedIdr = Decimal.max(toDecimal(collected), 0);
  const remainingIdr = Decimal.max(requiredIdr.minus(collectedIdr), 0);
  const daysRemaining = daysBetween(today, targetDate);
  const achieved = remainingIdr.isZero();

  let dailyTarget;
  if (achieved) dailyTarget = new Decimal(0);
  // Tenggat hari ini/terlewat: seluruh kekurangan jatuh tempo sekarang.
  else if (daysRemaining <= 0) dailyTarget = remainingIdr;
  else dailyTarget = money(remainingIdr.div(daysRemaining));

  const reasons = [];
  if (achieved) {
    reasons.push('GOAL_ACHIEVED');
  } else {
    if (daysRemaining <= 0) reasons.push('DEADLINE_PASSED');
    if (savingCapacity !== null && dailyTarget.greaterThan(toDecimal(savingCapacity))) {
      reasons.push('EXCEEDS_SAVING_CAPACITY');
    }
    if (rateChange.greaterThan(SAVING_THRESHOLDS.significantRateChange)) reasons.push('RATE_WEAKENING');
    if (
      baselineDailyTarget !== null &&
      toDecimal(baselineDailyTarget).greaterThan(0) &&
      dailyTarget.greaterThan(toDecimal(baselineDailyTarget).times(SAVING_THRESHOLDS.dailyTargetJump.plus(1)))
    ) {
      reasons.push('DAILY_TARGET_JUMP');
    }
  }

  const isDeficit = reasons.includes('DEADLINE_PASSED') || reasons.includes('EXCEEDS_SAVING_CAPACITY');
  const isAtRisk = reasons.includes('RATE_WEAKENING') || reasons.includes('DAILY_TARGET_JUMP');

  return {
    status: isDeficit ? 'DEFICIT' : isAtRisk ? 'AT_RISK' : 'ON_TRACK',
    reasons,
    achieved,
    dailyTarget,
    predictedRate,
    rateChange,
    requiredIdr,
    collectedIdr,
    remainingIdr,
    daysRemaining,
  };
}

/**
 * Rata-rata kemampuan menabung per hari dari histori transaksi.
 * Null kalau belum ada pemasukan tercatat -- tanpa pemasukan, angka "kapasitas" negatif
 * hanya mencerminkan data yang belum lengkap, bukan kondisi defisit sebenarnya.
 */
export function averageSavingCapacity({ income, expense, firstDate, today, windowDays }) {
  const incomeDec = toDecimal(income);
  if (!firstDate || !incomeDec.greaterThan(0)) return null;

  const observedDays = Math.min(windowDays, daysBetween(firstDate, today) + 1);
  return incomeDec.minus(toDecimal(expense)).div(Math.max(observedDays, 1)).toDecimalPlaces(2, Decimal.ROUND_DOWN);
}
