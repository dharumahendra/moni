import type { BurnDownChart, BurnDownPoint, Transaction } from "@/types/api";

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
  /** Bulan lalu (garis actual), bulan berjalan (hari ini), atau bulan depan (garis projected). */
  kind: "past" | "current" | "future";
  /** Sisa kebutuhan dana (IDR) di akhir bulan, atau hari ini untuk bulan berjalan. */
  remaining: number;
  /** Sisa menurut rencana (garis ideal) di tanggal yang sama. */
  planned: number | null;
  /** Tinggi batang dan penanda rencana, 0–100 terhadap nilai terbesar yang tampil. */
  height: number;
  plannedHeight: number | null;
};

const MAX_BARS = 12;

/**
 * Seri harian `GET /goals/:id/burn-down-chart` → satu batang per bulan: titik terakhir tiap bulan (bulan berjalan =
 * hari ini). Maksimal 12 batang dari awal sampai bulan berangkat.
 */
export function burnDownMonths(chart: BurnDownChart): BurnDownMonth[] {
  const { today } = chart.meta;
  const currentMonth = today.slice(0, 7);
  const byMonth = new Map<string, BurnDownPoint>();
  for (const point of chart.series) {
    if (point.date > today && point.projected === null) continue;
    const month = point.date.slice(0, 7);
    if (month === currentMonth && point.date > today) continue;
    byMonth.set(month, point);
  }

  let months = [...byMonth.entries()].map(([month, point]): Omit<BurnDownMonth, "height" | "plannedHeight"> => {
    const kind = month < currentMonth ? "past" : month === currentMonth ? "current" : "future";
    return { month, kind, remaining: (kind === "future" ? point.projected : point.actual) ?? 0, planned: point.ideal };
  });

  // Lebih dari 12 bulan: gabung beberapa bulan per batang (dihitung dari bulan berangkat ke belakang) supaya
  // rentangnya tetap utuh sampai bulan berangkat. Tiap batang = bulan terakhirnya, atau bulan berjalan.
  if (months.length > MAX_BARS) {
    const size = Math.ceil(months.length / MAX_BARS);
    const grouped: typeof months = [];
    for (let end = months.length; end > 0; end -= size) {
      const group = months.slice(Math.max(0, end - size), end);
      grouped.unshift(group.find((m) => m.kind === "current") ?? group[group.length - 1]);
    }
    months = grouped;
  }

  const max = Math.max(1, ...months.flatMap((m) => [m.remaining, m.planned ?? 0]));
  const scale = (value: number) => Math.round((value / max) * 1000) / 10;
  return months.map((m) => ({ ...m, height: scale(m.remaining), plannedHeight: m.planned === null ? null : scale(m.planned) }));
}
