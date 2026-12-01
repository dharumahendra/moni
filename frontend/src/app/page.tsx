import { RequireAuth } from "@/components/auth/guards";
import { TemporaryHome } from "@/components/auth/TemporaryHome";

// Konten halaman ini baru dirender setelah sesi dipulihkan di browser (token di memori, cookie refresh milik
// domain backend), jadi navigasi ke sini memang tidak instan.
export const instant = false;

export default function Home() {
  return (
    <RequireAuth>
      <TemporaryHome />
    </RequireAuth>
  );
}
