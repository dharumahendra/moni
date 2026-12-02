/**
 * Klien HTTP ke backend MONI.
 *
 * - Access token hanya disimpan di memori (bukan localStorage), diset oleh AuthProvider.
 * - Refresh token ada di cookie httpOnly dengan path /api/v1/auth, jadi semua request /auth/* dikirim dengan
 *   `withCredentials: true`.
 * - Saat request terproteksi dibalas 401, interceptor memanggil /auth/refresh sekali (dibagi bersama oleh request
 *   yang gagal berbarengan), lalu mengulang request. Kalau refresh gagal, sesi dianggap berakhir.
 * - Semua error diubah menjadi `ApiError` dengan `code` dan `message` dari server.
 */

import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import type { ApiEnvelope, ApiErrorBody, FieldErrorDetail, PageMeta, Session } from "@/types/api";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api/v1";

// ---------------------------------------------------------------------------------------------------------------
// Token di memori

let accessToken: string | null = null;

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token;
  },
};

type Listener = () => void;
const sessionExpiredListeners = new Set<Listener>();

/** Dipanggil saat refresh gagal (sesi habis/dicabut). Mengembalikan fungsi untuk berhenti mendengarkan. */
export function onSessionExpired(listener: Listener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

// ---------------------------------------------------------------------------------------------------------------
// Error

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly requestId?: string;

  constructor(status: number, code: string, message: string, details?: unknown, requestId?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }

  /** Error validasi per field (`details: [{ field, message }]`) kalau ada. */
  get fieldErrors(): FieldErrorDetail[] {
    if (!Array.isArray(this.details)) return [];
    return this.details.filter(
      (d): d is FieldErrorDetail =>
        typeof d === "object" && d !== null && typeof d.field === "string" && typeof d.message === "string",
    );
  }
}

export const NETWORK_ERROR_MESSAGE = "Tidak bisa terhubung ke server. Periksa koneksi internetmu lalu coba lagi.";

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (axios.isAxiosError(error)) {
    const response = error.response;
    if (!response) return new ApiError(0, "NETWORK_ERROR", NETWORK_ERROR_MESSAGE);
    const body = response.data as Partial<ApiErrorBody> | undefined;
    const requestId = response.headers?.["x-request-id"] as string | undefined;
    if (body?.error?.code) {
      return new ApiError(response.status, body.error.code, body.error.message, body.error.details, requestId);
    }
    return new ApiError(response.status, "UNKNOWN_ERROR", "Terjadi kesalahan. Coba lagi nanti.", undefined, requestId);
  }
  return new ApiError(0, "UNKNOWN_ERROR", error instanceof Error ? error.message : "Terjadi kesalahan.");
}

// ---------------------------------------------------------------------------------------------------------------
// Instance & interceptor

export const api = axios.create({
  baseURL: API_URL,
  headers: { Accept: "application/json" },
});

const isAuthPath = (url = "") => url.startsWith("/auth/");
/** Endpoint yang 401-nya berarti kredensial salah, bukan token kedaluwarsa: jangan dicoba refresh. */
const skipRefresh = (url = "") =>
  url.startsWith("/auth/login") || url.startsWith("/auth/register") || url.startsWith("/auth/refresh");

api.interceptors.request.use((config) => {
  if (isAuthPath(config.url)) config.withCredentials = true;
  const token = tokenStore.get();
  if (token && !config.headers.has("Authorization")) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

let refreshPromise: Promise<Session> | null = null;

/** Memulihkan/memperpanjang sesi dari cookie refresh token. Panggilan berbarengan berbagi satu request. */
export function refreshSession(): Promise<Session> {
  refreshPromise ??= api
    .post<ApiEnvelope<Session>>("/auth/refresh")
    .then((res) => {
      tokenStore.set(res.data.data.accessToken);
      return res.data.data;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

api.interceptors.response.use(undefined, async (error: unknown) => {
  if (!(error instanceof AxiosError) || !error.config) throw toApiError(error);
  const config = error.config as RetriableConfig;

  // 401 karena password salah (mis. konfirmasi hapus akun) bukan token kedaluwarsa: jangan refresh lalu kirim ulang.
  const wrongCredentials = (error.response?.data as { error?: { code?: string } } | undefined)?.error?.code === "INVALID_CREDENTIALS";
  if (error.response?.status === 401 && !config._retried && !wrongCredentials && !skipRefresh(config.url)) {
    config._retried = true;
    try {
      const session = await refreshSession();
      config.headers.set("Authorization", `Bearer ${session.accessToken}`);
      return api.request(config);
    } catch {
      tokenStore.set(null);
      sessionExpiredListeners.forEach((listener) => listener());
      throw toApiError(error);
    }
  }

  throw toApiError(error);
});

/** Request lalu kembalikan isi `data` dari envelope `{ data }`. */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const res = await api.request<ApiEnvelope<T>>(config);
  // 204 No Content (mis. DELETE) tidak punya body.
  return res.data?.data;
}

/** Untuk endpoint list: kembalikan `data` beserta `meta` paginasi. */
export async function requestPage<T>(config: AxiosRequestConfig): Promise<{ data: T; meta: PageMeta }> {
  const res = await api.request<ApiEnvelope<T> & { meta: PageMeta }>(config);
  return { data: res.data.data, meta: res.data.meta };
}
