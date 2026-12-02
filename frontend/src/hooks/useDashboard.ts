"use client";

import { useQuery } from "@tanstack/react-query";
import { request, requestPage } from "@/lib/api";
import { monthRange } from "@/lib/format";
import type { GoalDashboard, Transaction } from "@/types/api";
import { dashboardKeys } from "./queryKeys";

/** Satu request untuk kartu progres, target harian, kurs, dan peringatan sebuah target (FR-08). */
export function useGoalDashboard(goalId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.goal(goalId ?? ""),
    queryFn: async () => (await request<{ dashboard: GoalDashboard }>({ url: `/goals/${goalId}/dashboard` })).dashboard,
    enabled: Boolean(goalId),
  });
}

/** Transaksi satu bulan (maks 100) untuk ringkasan pengeluaran. */
export function useMonthTransactions(month: string) {
  return useQuery({
    queryKey: dashboardKeys.month(month),
    queryFn: async () => {
      const page = await requestPage<{ transactions: Transaction[] }>({
        url: "/transactions",
        params: { ...monthRange(month), page: 1, perPage: 100 },
      });
      return { transactions: page.data.transactions, total: page.meta.total };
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
