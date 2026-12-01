import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { api } from "@/lib/api";

export type MockReply = { status: number; data?: unknown; headers?: Record<string, string> };
export type MockHandler = (config: InternalAxiosRequestConfig) => MockReply | Promise<MockReply>;

/**
 * Mengganti adapter axios dengan handler palsu. Mengembalikan daftar request yang terekam.
 * Status >= 400 dilempar sebagai AxiosError, sama seperti adapter asli.
 */
export function mockApi(handler: MockHandler) {
  const calls: InternalAxiosRequestConfig[] = [];
  const adapter: AxiosAdapter = async (config) => {
    calls.push(config);
    const reply = await handler(config);
    const response = {
      data: reply.data,
      status: reply.status,
      statusText: String(reply.status),
      headers: new AxiosHeaders(reply.headers ?? {}),
      config,
    };
    if (reply.status >= 400) {
      throw new AxiosError(`Request failed with status code ${reply.status}`, "ERR_BAD_REQUEST", config, null, response);
    }
    return response;
  };
  api.defaults.adapter = adapter;
  return calls;
}

export const errorBody = (code: string, message: string, details?: unknown) => ({
  error: { code, message, ...(details ? { details } : {}) },
});

export const sessionBody = (accessToken = "token-baru") => ({
  data: {
    user: { id: "u1", name: "Budi", email: "budi@contoh.com", createdAt: "2026-12-01T00:00:00.000Z" },
    accessToken,
    tokenType: "Bearer",
    expiresIn: 900,
  },
});

/** Contoh goal untuk test; field bisa ditimpa. */
export const goalFixture = (overrides: Record<string, unknown> = {}) => ({
  id: "g1",
  destinationCountry: "Australia",
  targetCurrency: "AUD",
  targetDate: "2027-07-01",
  targetAmount: "25000.50",
  status: "ACTIVE",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...overrides,
});

/** Kurs contoh: 1 AUD = Rp 10.000 (rate = AUD per 1 IDR). */
export const ratesBody = () => ({
  data: [
    { id: "r1", baseCurrency: "IDR", targetCurrency: "AUD", rate: "0.0001", date: "2026-11-30T00:00:00.000Z", source: "frankfurter" },
    { id: "r2", baseCurrency: "IDR", targetCurrency: "JPY", rate: "0.01", date: "2026-11-30T00:00:00.000Z", source: "frankfurter" },
  ],
});

/** Kategori contoh (subset kategori standar). */
export const categoriesFixture = () => [
  { id: "c-makan", name: "Makanan Pokok", type: "ESSENTIAL" },
  { id: "c-trans", name: "Transportasi", type: "ESSENTIAL" },
  { id: "c-kopi", name: "Kopi/Snack", type: "NON_ESSENTIAL" },
  { id: "c-hibur", name: "Hiburan", type: "NON_ESSENTIAL" },
];

/** Contoh transaksi; field bisa ditimpa. */
export const transactionFixture = (overrides: Record<string, unknown> = {}) => ({
  id: "t1",
  date: "2026-12-01",
  amount: "35000",
  type: "EXPENSE",
  categoryId: "c-kopi",
  category: { id: "c-kopi", name: "Kopi/Snack", type: "NON_ESSENTIAL" },
  description: "Kopi susu",
  source: "MANUAL",
  csvUploadId: null,
  createdAt: "2026-12-01T08:00:00.000Z",
  ...overrides,
});

/** Body GET /transactions dengan meta. */
export const transactionPage = (transactions: unknown[], meta: Partial<{ page: number; perPage: number; total: number }> = {}) => ({
  data: { transactions },
  meta: { page: 1, perPage: 20, total: transactions.length, ...meta },
});
