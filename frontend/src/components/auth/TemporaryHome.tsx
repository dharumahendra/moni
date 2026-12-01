"use client";

import { Button, Card } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { copy } from "@/lib/copy";

/** Beranda sementara sampai app shell + dashboard dibuat (checklist langkah 4 & 7). */
export function TemporaryHome() {
  const { user, logout } = useAuth();
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="flex w-full max-w-sm flex-col gap-4 text-center">
        <p className="text-h1 text-ink">{copy.home.greeting(user?.name ?? "")}</p>
        <p className="text-muted">{copy.home.placeholder}</p>
        <Button variant="secondary" onClick={() => logout()}>
          {copy.home.logout}
        </Button>
      </Card>
    </main>
  );
}
