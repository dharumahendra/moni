import { burnDownPlan, summarizeMonth } from "@/lib/dashboard";
import type { Category, Transaction } from "@/types/api";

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

describe("burnDownPlan", () => {
  it("turun linear dari 100 ke 0 dan menandai bulan berjalan", () => {
    const months = burnDownPlan({
      createdAt: "2026-07-01T03:00:00Z",
      targetDate: "2027-03-15",
      percentage: 62,
      today: "2026-12-02",
    });
    expect(months.map((m) => m.month)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
    ]);
    expect(months[0].planned).toBeLessThan(100);
    expect(months.at(-1)?.planned).toBe(0);
    for (let i = 1; i < months.length; i++) expect(months[i].planned).toBeLessThanOrEqual(months[i - 1].planned);

    const current = months.filter((m) => m.current);
    expect(current).toHaveLength(1);
    expect(current[0]).toMatchObject({ month: "2026-12", actual: 38 });
    expect(months.find((m) => m.month === "2026-11")?.actual).toBeUndefined();
  });

  it("membatasi jumlah bulan dan tetap menampilkan bulan berjalan", () => {
    const months = burnDownPlan({
      createdAt: "2025-01-10T00:00:00Z",
      targetDate: "2028-06-01",
      percentage: 10,
      today: "2026-12-02",
    });
    expect(months.length).toBe(12);
    expect(months.some((m) => m.current)).toBe(true);
  });

  it("satu bulan kalau target dibuat dan jatuh tempo di bulan yang sama", () => {
    const months = burnDownPlan({ createdAt: "2026-12-01T00:00:00Z", targetDate: "2026-12-20", percentage: 0, today: "2026-12-02" });
    expect(months).toEqual([{ month: "2026-12", planned: 0, current: true, actual: 100 }]);
  });
});
