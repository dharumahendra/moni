"use client";

/**
 * State sesi login. Access token disimpan di memori lewat `tokenStore`, jadi setiap kali aplikasi dibuka
 * sesi dipulihkan dengan memanggil /auth/refresh (cookie httpOnly).
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, onSessionExpired, refreshSession, request, tokenStore } from "@/lib/api";
import { HOME_PATH } from "@/lib/routes";
import type { LoginInput, RegisterInput, Session, User } from "@/types/api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  /** true kalau sesi berakhir karena user menekan Keluar (bukan sesi kedaluwarsa). */
  loggedOut: boolean;
  login: (input: LoginInput) => Promise<User>;
  /** Daftar lalu langsung login. */
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  /** Hapus akun permanen (`DELETE /auth/me`, wajib password), lalu keluar. Error dilempar ke pemanggil. */
  deleteAccount: (password: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type State = { status: AuthStatus; user: User | null; loggedOut: boolean };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>({ status: "loading", user: null, loggedOut: false });

  const signedOut = useCallback(
    (loggedOut = false) => {
      tokenStore.set(null);
      queryClient.clear();
      setState({ status: "unauthenticated", user: null, loggedOut });
    },
    [queryClient],
  );

  // Pulihkan sesi dari cookie saat aplikasi dibuka.
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((session) => {
        if (!cancelled) setState({ status: "authenticated", user: session.user, loggedOut: false });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "unauthenticated", user: null, loggedOut: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Refresh gagal di tengah pemakaian (cookie kedaluwarsa/dicabut) → keluar.
  useEffect(() => onSessionExpired(() => signedOut()), [signedOut]);

  const login = useCallback(async (input: LoginInput) => {
    const session = await request<Session>({ url: "/auth/login", method: "POST", data: input });
    tokenStore.set(session.accessToken);
    setState({ status: "authenticated", user: session.user, loggedOut: false });
    return session.user;
  }, []);

  const register = useCallback(
    async (input: RegisterInput) => {
      await request<{ user: User }>({ url: "/auth/register", method: "POST", data: input });
      return login({ email: input.email, password: input.password });
    },
    [login],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Tetap keluar di sisi client walaupun request gagal (mis. offline).
    } finally {
      signedOut(true);
    }
  }, [signedOut]);

  const deleteAccount = useCallback(
    async (password: string) => {
      await request<void>({ url: "/auth/me", method: "DELETE", data: { password } });
      signedOut(true);
    },
    [signedOut],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout, deleteAccount }),
    [state, login, register, logout, deleteAccount],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth harus dipakai di dalam <AuthProvider>");
  return context;
}

/** Hanya izinkan redirect ke path internal (cegah open redirect lewat `?next=`). */
export function safeNextPath(next: string | null | undefined, fallback = HOME_PATH): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
