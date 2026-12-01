import { RequireAuth } from "@/components/auth/guards";
import { AppShell } from "@/components/shell/AppShell";

// Semua halaman di grup ini butuh login. Sesi baru diketahui di browser (token di memori, cookie refresh
// milik domain backend), jadi saat prerender `RequireAuth` belum merender halaman. Karena itu setiap
// page.tsx di grup ini menulis `export const instant = false` (validasi instant Next berjalan per halaman).
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
