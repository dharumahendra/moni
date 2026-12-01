"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { safeNextPath, useAuth } from "@/lib/auth";

function FullPageLoader() {
  return (
    <div role="status" className="flex flex-1 items-center justify-center p-8 text-muted">
      <span className="mr-3 size-5 animate-spin rounded-full border-2 border-line border-t-primary" aria-hidden />
      Memuat…
    </div>
  );
}

/** Halaman yang butuh login. Belum login → /login?next=<halaman ini>. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status !== "unauthenticated") return;
    const here = window.location.pathname + window.location.search;
    router.replace(here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`);
  }, [status, router]);

  if (status !== "authenticated") return <FullPageLoader />;
  return children;
}

/**
 * Halaman tamu (masuk/daftar). Form langsung tampil (tanpa menunggu cek sesi) supaya halaman bisa
 * di-prerender; kalau ternyata sudah login → ke `?next=` atau beranda.
 */
export function GuestOnly({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status !== "authenticated") return;
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(safeNextPath(next));
  }, [status, router]);

  if (status === "authenticated") return <FullPageLoader />;
  return children;
}
