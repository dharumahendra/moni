"use client";

/**
 * State sesi login. Access token disimpan di memori lewat `tokenStore`, jadi setiap kali aplikasi dibuka
 * sesi dipulihkan dengan memanggil /auth/refresh (cookie httpOnly).
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, onSessionExpired, refreshSession, request, tokenStore } from "@/lib/api";
import type { LoginInput, RegisterInput, Session, User } from "@/types/api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  login: (input: LoginInput) => Promise<User>;
  /** Daftar lalu langsung login. */
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type State = { status: AuthStatus; user: User | null };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>({ status: "loading", user: null });

  const signedOut = useCallback(() => {
    tokenStore.set(null);
    queryClient.clear();
    setState({ status: "unauthenticated", user: null });
  }, [queryClient]);

  // Pulihkan sesi dari cookie saat aplikasi dibuka.
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((session) => {
        if (!cancelled) setState({ status: "authenticated", user: session.user });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "unauthenticated", user: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Refresh gagal di tengah pemakaian (cookie kedaluwarsa/dicabut) → keluar.
  useEffect(() => onSessionExpired(signedOut), [signedOut]);

  const login = useCallback(async (input: LoginInput) => {
    const session = await request<Session>({ url: "/auth/login", method: "POST", data: input });
    tokenStore.set(session.accessToken);
    setState({ status: "authenticated", user: session.user });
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
      signedOut();
    }
  }, [signedOut]);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout }),
    [state, login, register, logout],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth harus dipakai di dalam <AuthProvider>");
  return context;
}

/** Hanya izinkan redirect ke path internal (cegah open redirect lewat `?next=`). */
export function safeNextPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
