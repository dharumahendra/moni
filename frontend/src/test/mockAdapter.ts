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
