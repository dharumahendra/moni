import type { ExchangeRate } from "@/types/api";

/** Rupiah per 1 unit mata uang tujuan (kebalikan dari `rate`). */
export function idrPerUnit(rate: ExchangeRate | undefined): number | null {
  const value = rate ? Number(rate.rate) : NaN;
  return Number.isFinite(value) && value > 0 ? 1 / value : null;
}

/** Perkiraan Rupiah untuk tampilan saja (bukan untuk dikirim ke API). */
export function estimateIdr(amount: string, rate: ExchangeRate | undefined): number | null {
  const perUnit = idrPerUnit(rate);
  const value = Number(amount);
  if (perUnit === null || !amount || !Number.isFinite(value) || value <= 0) return null;
  return value * perUnit;
}
