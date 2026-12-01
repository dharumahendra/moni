"use client";

import { useQuery } from "@tanstack/react-query";
import { request } from "@/lib/api";
import type { ExchangeRate } from "@/types/api";

/** Kurs terbaru per mata uang (diperbarui cron backend sehari sekali). */
export function useLatestRates() {
  return useQuery({
    queryKey: ["exchange-rates", "latest"],
    queryFn: () => request<ExchangeRate[]>({ url: "/exchange-rates/latest" }),
    staleTime: 60 * 60 * 1000,
    select: (rates) => new Map(rates.map((rate) => [rate.targetCurrency, rate])),
  });
}
