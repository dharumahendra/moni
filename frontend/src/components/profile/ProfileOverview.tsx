"use client";

import { useState } from "react";
import { IconLogout } from "@tabler/icons-react";
import { Avatar } from "@/components/shell/Avatar";
import { Button, Card } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { copy } from "@/lib/copy";

/**
 * Kartu akun + tombol Keluar. Bagian lain Profil (riwayat upload CSV, hapus akun) menyusul di langkah 8 & 10.
 * Setelah keluar, `RequireAuth` mengarahkan ke /login.
 */
export function ProfileOverview() {
  const { user, logout } = useAuth();
  const [pending, setPending] = useState(false);

  if (!user) return null;

  async function handleLogout() {
    setPending(true);
    await logout();
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Card className="flex items-center gap-4">
        <Avatar name={user.name} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-h3 font-bold text-ink">{user.name}</p>
          <p className="truncate text-muted">{user.email}</p>
        </div>
      </Card>

      <Button variant="dangerGhost" className="self-start" loading={pending} onClick={handleLogout}>
        <IconLogout size={18} aria-hidden />
        {copy.profile.logout}
      </Button>
    </div>
  );
}
