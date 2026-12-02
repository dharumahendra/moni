import { daysBetween, shiftMonth } from "@/lib/format";
import type { Transaction } from "@/types/api";

export type MonthTotals = {
  income: number;
  expense: number;
  essential: number;
  nonEssential: number;
  uncategorized: number;
};

/** Ringkasan satu bulan dari daftar transaksi: pemasukan, pengeluaran, dan pengeluaran per jenis kategori. */
export function summarizeMonth(transactions: Transaction[]): MonthTotals {
  const totals: MonthTotals = { income: 0, expense: 0, essential: 0, nonEssential: 0, uncategorized: 0 };
  for (const t of transactions) {
    const amount = Number(t.amount);
    if (t.type === "INCOME") {
      totals.income += amount;
      continue;
    }
    totals.expense += amount;
    if (t.category?.type === "ESSENTIAL") totals.essential += amount;
    else if (t.category?.type === "NON_ESSENTIAL") totals.nonEssential += amount;
    else totals.uncategorized += amount;
  }
  return totals;
}

export type BurnDownMonth = {
  /** "YYYY-MM" */
  month: string;
  /** Sisa target menurut rencana linear, 0–100. */
  planned: number;
  /** Sisa target sebenarnya, hanya untuk bulan berjalan. */
  actual?: number;
  current: boolean;
};

const MAX_BARS = 12;

function endOfMonth(month: string): string {
  const next = shiftMonth(month, 1);
  const d = new Date(`${next}-01T00:00:00Z`);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/**
 * Rencana sisa target per bulan (turun linear dari tanggal target dibuat sampai tanggal berangkat), dengan posisi
 * sebenarnya di bulan berjalan. Backend belum punya riwayat saldo per bulan, jadi bulan lalu hanya berupa rencana.
 */
export function burnDownPlan(input: {
  createdAt: string;
  targetDate: string;
  /** Persentase terkumpul 0–100. */
  percentage: number;
  today: string;
}): BurnDownMonth[] {
  const created = input.createdAt.slice(0, 10);
  const startMonth = created.slice(0, 7);
  const endMonth = input.targetDate.slice(0, 7);
  const currentMonth = input.today.slice(0, 7);
  const totalDays = Math.max(1, daysBetween(created, input.targetDate));

  const months: string[] = [];
  for (let m = startMonth; m <= endMonth; m = shiftMonth(m, 1)) months.push(m);
  if (months.length === 0) months.push(endMonth);

  let window = months;
  if (months.length > MAX_BARS) {
    const at = Math.max(0, months.indexOf(currentMonth));
    const from = Math.min(Math.max(0, at - 4), months.length - MAX_BARS);
    window = months.slice(from, from + MAX_BARS);
  }

  return window.map((month) => {
    const elapsed = Math.min(totalDays, Math.max(0, daysBetween(created, endOfMonth(month))));
    const planned = Math.round((1 - elapsed / totalDays) * 100);
    const current = month === currentMonth;
    return {
      month,
      planned: Math.max(0, planned),
      current,
      ...(current && { actual: Math.round(Math.min(100, Math.max(0, 100 - input.percentage))) }),
    };
  });
}
