"use client";

import { useQuery } from "@tanstack/react-query";
import { request } from "@/lib/api";
import type { ExchangeRate, RateHistory } from "@/types/api";

/** Kurs terbaru per mata uang (diperbarui cron backend sehari sekali). */
export function useLatestRates() {
  return useQuery({
    queryKey: ["exchange-rates", "latest"],
    queryFn: () => request<ExchangeRate[]>({ url: "/exchange-rates/latest" }),
    staleTime: 60 * 60 * 1000,
    select: (rates) => new Map(rates.map((rate) => [rate.targetCurrency, rate])),
  });
}

/** Riwayat kurs harian satu mata uang (default 30 hari) untuk sparkline di kartu Kurs. */
export function useRateHistory(currency: string | undefined, days = 30) {
  return useQuery({
    queryKey: ["exchange-rates", "history", currency, days],
    queryFn: () => request<RateHistory>({ url: "/exchange-rates/history", params: { target: currency, days } }),
    enabled: Boolean(currency),
    staleTime: 60 * 60 * 1000,
  });
}
