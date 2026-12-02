import { AxiosError } from "axios";
import { ApiError, api, onSessionExpired, refreshSession, request, tokenStore } from "../api";
import { errorBody, mockApi, sessionBody } from "@/test/mockAdapter";

const auth = (config: { headers: { get: (name: string) => unknown } }) => config.headers.get("Authorization");

beforeEach(() => tokenStore.set(null));

describe("request", () => {
  it("membuka envelope { data } dan memasang Bearer token", async () => {
    tokenStore.set("abc");
    const calls = mockApi(() => ({ status: 200, data: { data: { goals: [] } } }));
    await expect(request({ url: "/goals" })).resolves.toEqual({ goals: [] });
    expect(auth(calls[0])).toBe("Bearer abc");
    expect(calls[0].withCredentials).toBeFalsy();
  });

  it("endpoint /auth/* dikirim dengan credentials (cookie refresh token)", async () => {
    const calls = mockApi(() => ({ status: 200, data: sessionBody() }));
    await api.post("/auth/login", { email: "a@b.c", password: "x" });
    expect(calls[0].withCredentials).toBe(true);
  });
});

describe("error", () => {
  it("diubah menjadi ApiError dengan code, message, dan details per field", async () => {
    mockApi(() => ({
      status: 400,
      data: errorBody("VALIDATION_ERROR", "Data yang dikirim tidak valid", [
        { field: "email", message: "Format email tidak valid" },
      ]),
      headers: { "x-request-id": "req-123" },
    }));
    const error = (await request({ url: "/goals", method: "POST" }).catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR", requestId: "req-123" });
    expect(error.fieldErrors).toEqual([{ field: "email", message: "Format email tidak valid" }]);
  });

  it("tanpa response = NETWORK_ERROR", async () => {
    api.defaults.adapter = async (config) => {
      throw new AxiosError("Network Error", "ERR_NETWORK", config);
    };
    await expect(request({ url: "/goals" })).rejects.toMatchObject({ code: "NETWORK_ERROR", status: 0 });
  });
});

describe("refresh otomatis", () => {
  it("401 → refresh sekali → ulangi request dengan token baru", async () => {
    tokenStore.set("lama");
    const calls = mockApi((config) => {
      if (config.url === "/auth/refresh") return { status: 200, data: sessionBody("baru") };
      return auth(config) === "Bearer baru"
        ? { status: 200, data: { data: { ok: true } } }
        : { status: 401, data: errorBody("UNAUTHORIZED", "Token tidak valid atau sudah kedaluwarsa") };
    });

    await expect(request({ url: "/goals" })).resolves.toEqual({ ok: true });
    expect(calls.map((c) => c.url)).toEqual(["/goals", "/auth/refresh", "/goals"]);
    expect(tokenStore.get()).toBe("baru");
  });

  it("request berbarengan berbagi satu panggilan refresh", async () => {
    tokenStore.set("lama");
    const calls = mockApi((config) => {
      if (config.url === "/auth/refresh") return { status: 200, data: sessionBody("baru") };
      return auth(config) === "Bearer baru"
        ? { status: 200, data: { data: config.url } }
        : { status: 401, data: errorBody("UNAUTHORIZED", "kedaluwarsa") };
    });

    await Promise.all([request({ url: "/goals" }), request({ url: "/alerts" }), request({ url: "/categories" })]);
    expect(calls.filter((c) => c.url === "/auth/refresh")).toHaveLength(1);
  });

  it("refresh gagal → token dihapus, listener sesi habis dipanggil, error asli dilempar", async () => {
    tokenStore.set("lama");
    const expired = jest.fn();
    const stop = onSessionExpired(expired);
    mockApi(() => ({ status: 401, data: errorBody("UNAUTHORIZED", "Sesi tidak valid, silakan login ulang") }));

    await expect(request({ url: "/goals" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(tokenStore.get()).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
    stop();
  });

  it("401 dari login (password salah) tidak memicu refresh", async () => {
    const calls = mockApi(() => ({ status: 401, data: errorBody("INVALID_CREDENTIALS", "Email atau password salah") }));
    await expect(api.post("/auth/login", {})).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      message: "Email atau password salah",
    });
    expect(calls).toHaveLength(1);
  });

  it("401 INVALID_CREDENTIALS di endpoint lain (konfirmasi password hapus akun) juga tidak memicu refresh", async () => {
    tokenStore.set("akses");
    const calls = mockApi(() => ({ status: 401, data: errorBody("INVALID_CREDENTIALS", "Password salah") }));
    await expect(api.delete("/auth/me", { data: { password: "x" } })).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect(calls).toHaveLength(1);
    expect(tokenStore.get()).toBe("akses");
  });

  it("refreshSession menyimpan access token baru", async () => {
    mockApi(() => ({ status: 200, data: sessionBody("dari-cookie") }));
    await expect(refreshSession()).resolves.toMatchObject({ user: { name: "Budi" } });
    expect(tokenStore.get()).toBe("dari-cookie");
  });
});
