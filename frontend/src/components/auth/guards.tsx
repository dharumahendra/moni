"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PlaneLoader } from "@/components/ui";
import { safeNextPath, useAuth } from "@/lib/auth";
import { HOME_PATH } from "@/lib/routes";

function FullPageLoader() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-page p-8">
      <PlaneLoader className="plane-loader-delay" />
    </div>
  );
}

/**
 * Halaman yang butuh login. Belum login / sesi kedaluwarsa → /login?next=<halaman ini> supaya bisa kembali.
 * Setelah menekan Keluar → /login tanpa `next`.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status, loggedOut } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status !== "unauthenticated") return;
    const here = window.location.pathname + window.location.search;
    const plain = loggedOut || here === "/" || here === HOME_PATH;
    router.replace(plain ? "/login" : `/login?next=${encodeURIComponent(here)}`);
  }, [status, loggedOut, router]);

  if (status !== "authenticated") return <FullPageLoader />;
  return children;
}

/**
 * Halaman tamu (masuk/daftar). Form langsung tampil (tanpa menunggu cek sesi) supaya halaman bisa
 * di-prerender; kalau ternyata sudah login → ke `?next=` atau dashboard.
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
