import { burnDownMonths, summarizeMonth } from "@/lib/dashboard";
import { addDays, daysBetween } from "@/lib/format";
import type { BurnDownChart, BurnDownPoint, Category, Transaction } from "@/types/api";

const essential: Category = { id: "c1", name: "Makanan Pokok", type: "ESSENTIAL" };
const nonEssential: Category = { id: "c2", name: "Hiburan", type: "NON_ESSENTIAL" };

function tx(amount: string, type: Transaction["type"], category: Category | null = null): Transaction {
  return {
    id: amount + type + (category?.id ?? "-"),
    date: "2026-12-01",
    amount,
    type,
    categoryId: category?.id ?? null,
    category,
    description: null,
    source: "MANUAL",
    csvUploadId: null,
    createdAt: "2026-12-01T00:00:00Z",
  };
}

describe("summarizeMonth", () => {
  it("memisahkan pemasukan, pengeluaran, dan jenis kategori", () => {
    const totals = summarizeMonth([
      tx("6500000", "INCOME"),
      tx("45000", "EXPENSE", essential),
      tx("54000.50", "EXPENSE", nonEssential),
      tx("10000", "EXPENSE"),
    ]);
    expect(totals).toEqual({
      income: 6500000,
      expense: 109000.5,
      essential: 45000,
      nonEssential: 54000.5,
      uncategorized: 10000,
    });
  });

  it("nol semua untuk daftar kosong", () => {
    expect(summarizeMonth([])).toEqual({ income: 0, expense: 0, essential: 0, nonEssential: 0, uncategorized: 0 });
  });
});

/** Seri harian seperti dari backend: actual s/d today, projected today…target, ideal sepanjang rentang. */
function chart(start: string, today: string, target: string, values: { start: number; today: number; perDay: number }): BurnDownChart {
  const series: BurnDownPoint[] = [];
  const total = daysBetween(start, target);
  const elapsed = daysBetween(start, today);
  for (let i = 0; i <= total; i++) {
    const date = addDays(start, i);
    const ideal = Math.round(values.start * (1 - i / total));
    const actual = i <= elapsed ? Math.round(values.start + ((values.today - values.start) * i) / Math.max(1, elapsed)) : null;
    const projected = i >= elapsed ? Math.max(0, values.today - values.perDay * (i - elapsed)) : null;
    series.push({ date, ideal, actual, projected });
  }
  return {
    series,
    meta: {
      unit: "IDR", currency: "AUD", targetAmount: "3000.00", targetDate: target, startDate: start, today, range: "all",
      status: "ON_TRACK", savingCapacityPerDay: String(values.perDay), projectedShortfallIdr: 0,
      projectedCompletionDate: null, projectedOnTime: true, forecast: { model: null, fallback: true },
    },
  };
}

describe("burnDownMonths", () => {
  const data = chart("2026-10-15", "2026-12-03", "2027-03-15", { start: 30_000_000, today: 24_000_000, perDay: 200_000 });

  it("satu batang per bulan: actual untuk bulan lalu & berjalan, projected untuk bulan depan", () => {
    const months = burnDownMonths(data);
    expect(months.map((m) => [m.month, m.kind])).toEqual([
      ["2026-10", "past"],
      ["2026-11", "past"],
      ["2026-12", "current"],
      ["2027-01", "future"],
      ["2027-02", "future"],
      ["2027-03", "future"],
    ]);
    const point = (date: string) => data.series.find((p) => p.date === date)!;
    expect(months[1].remaining).toBe(point("2026-11-30").actual);
    expect(months[2]).toMatchObject({ remaining: 24_000_000, planned: point("2026-12-03").ideal });
    expect(months[3].remaining).toBe(point("2027-01-31").projected);
    expect(months.at(-1)?.planned).toBe(0);
  });

  it("tinggi relatif terhadap nilai terbesar (100 = batang tertinggi)", () => {
    const months = burnDownMonths(data);
    const heights = months.flatMap((m) => [m.height, m.plannedHeight ?? 0]);
    expect(Math.max(...heights)).toBe(100);
    expect(heights.every((h) => h >= 0 && h <= 100)).toBe(true);
  });

  it("lebih dari 12 bulan: digabung per beberapa bulan, tetap sampai bulan berangkat dan memuat bulan berjalan", () => {
    // Sep 2026 – Okt 2027 = 14 bulan → 2 bulan per batang.
    const months = burnDownMonths(chart("2026-09-10", "2026-12-04", "2027-10-29", { start: 5e7, today: 3.5e7, perDay: 1e5 }));
    expect(months.map((m) => m.month)).toEqual([
      "2026-10",
      "2026-12",
      "2027-02",
      "2027-04",
      "2027-06",
      "2027-08",
      "2027-10",
    ]);
    expect(months.find((m) => m.kind === "current")).toMatchObject({ month: "2026-12", remaining: 3.5e7 });
    expect(months.at(-1)?.planned).toBe(0);
  });

  it("target bertahun-tahun tetap maksimal 12 batang", () => {
    const months = burnDownMonths(chart("2025-01-10", "2026-12-03", "2028-06-01", { start: 9e7, today: 5e7, perDay: 1e5 }));
    expect(months.length).toBeLessThanOrEqual(12);
    expect(months.filter((m) => m.kind === "current").map((m) => m.month)).toEqual(["2026-12"]);
    expect(months.at(-1)?.month).toBe("2028-06");
  });

  it("target dan hari ini di bulan yang sama → satu batang", () => {
    const months = burnDownMonths(chart("2026-12-01", "2026-12-03", "2026-12-20", { start: 1e6, today: 9e5, perDay: 1e4 }));
    expect(months).toEqual([expect.objectContaining({ month: "2026-12", kind: "current", remaining: 900_000 })]);
  });
});
