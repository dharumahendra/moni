"use client";

import { useState } from "react";

/**
 * Dengan Cache Components, Next.js menyembunyikan halaman (React Activity) alih-alih melepasnya, jadi isi
 * form tetap ada saat halaman dibuka lagi. Untuk form "buat baru"/"ubah", panggil `reset()` setelah simpan
 * berhasil atau saat Batal, lalu pakai `key` di form supaya terpasang ulang dalam keadaan bersih.
 * Lihat node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md.
 */
export function useFormReset() {
  const [key, setKey] = useState(0);
  return { key, reset: () => setKey((k) => k + 1) };
}
