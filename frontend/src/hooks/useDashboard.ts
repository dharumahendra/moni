"use client";

import { useQuery } from "@tanstack/react-query";
import { request, requestPage } from "@/lib/api";
import { monthRange } from "@/lib/format";
import type { BurnDownChart, GoalDashboard, Transaction } from "@/types/api";
import { dashboardKeys } from "./queryKeys";

/** Satu request untuk kartu progres, target harian, kurs, dan peringatan sebuah target (FR-08). */
export function useGoalDashboard(goalId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.goal(goalId ?? ""),
    queryFn: async () => (await request<{ dashboard: GoalDashboard }>({ url: `/goals/${goalId}/dashboard` })).dashboard,
    enabled: Boolean(goalId),
  });
}

/** Seri harian burn-down (FR-09) sejak awal target; dikelompokkan per bulan di `lib/dashboard`. */
export function useBurnDownChart(goalId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.burnDown(goalId ?? ""),
    queryFn: async () =>
      (await request<{ burnDownChart: BurnDownChart }>({ url: `/goals/${goalId}/burn-down-chart`, params: { range: "all" } }))
        .burnDownChart,
    enabled: Boolean(goalId),
  });
}

/** Batas aman jumlah halaman (×100 transaksi) untuk ringkasan satu bulan. */
const MAX_MONTH_PAGES = 10;

/** Semua transaksi satu bulan untuk ringkasan (pemasukan, pengeluaran, per jenis kategori). */
export function useMonthTransactions(month: string) {
  return useQuery({
    queryKey: dashboardKeys.month(month),
    queryFn: async () => {
      const transactions: Transaction[] = [];
      let total = 0;
      for (let page = 1; page <= MAX_MONTH_PAGES; page++) {
        const res = await requestPage<{ transactions: Transaction[] }>({
          url: "/transactions",
          params: { ...monthRange(month), page, perPage: 100 },
        });
        transactions.push(...res.data.transactions);
        total = res.meta.total;
        if (transactions.length >= total || res.data.transactions.length === 0) break;
      }
      return { transactions, total };
    },
  });
}

/** 5 transaksi terbaru dari semua tanggal. */
export function useRecentTransactions() {
  return useQuery({
    queryKey: dashboardKeys.recent,
    queryFn: async () =>
      (await requestPage<{ transactions: Transaction[] }>({ url: "/transactions", params: { page: 1, perPage: 5 } })).data
        .transactions,
  });
}
