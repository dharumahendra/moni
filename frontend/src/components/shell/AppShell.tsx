"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { AvatarLink } from "./Avatar";
import { isActive, mainNav, pageTitle } from "./nav";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary";

function Logo({ className }: { className?: string }) {
  return (
    <Link href="/dashboard" className={cn("rounded text-[22px] font-extrabold tracking-tight text-primary", focusRing, className)}>
      MONI
    </Link>
  );
}

/** Desktop (≥ md): sidebar kiri dengan logo dan 4 menu. */
function Sidebar({ pathname }: { pathname: string }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-8 border-r border-line bg-surface px-4 py-6 md:flex">
      <Logo className="px-3" />
      <nav aria-label={copy.nav.mainLabel}>
        <ul className="flex flex-col gap-1">
          {mainNav.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium transition-colors",
                    active ? "bg-primary text-white" : "text-muted hover:bg-page hover:text-ink",
                    focusRing,
                  )}
                >
                  <Icon size={20} stroke={1.75} aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}

/** Mobile (< md): bottom nav 4 ikon dengan label. */
function BottomNav({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label={copy.nav.mainLabel}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {mainNav.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-badge font-medium",
                  active ? "text-primary" : "text-muted",
                  focusRing,
                )}
              >
                <Icon size={22} stroke={active ? 2 : 1.75} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Kerangka halaman setelah login. Desktop: sidebar + header (judul, avatar). Mobile: header (logo, avatar),
 * judul di atas konten, bottom nav. Dipakai di dalam `RequireAuth`, jadi `user` sudah tersedia.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const title = pageTitle(pathname);
  const name = user?.name ?? "";

  return (
    <div className="flex min-h-dvh flex-1">
      <a
        href="#konten"
        className="sr-only z-30 rounded-lg bg-primary px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {copy.nav.skipToContent}
      </a>
      <Sidebar pathname={pathname} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile: header logo + avatar. Desktop: logo sudah ada di sidebar. */}
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b border-line bg-surface px-4 md:hidden">
          <Logo />
          <AvatarLink name={name} />
        </header>

        <main id="konten" tabIndex={-1} className="flex-1 px-4 pt-5 pb-24 outline-none md:px-8 md:pt-7 md:pb-10">
          <div className="w-full max-w-5xl">
            {/* Baris judul: desktop judul kiri + avatar kanan (handoff §5). */}
            <div className="mb-5 flex min-h-9 items-center justify-between gap-4 md:mb-6">
              {title && <h1 className="text-h1">{title}</h1>}
              <div className="ml-auto hidden md:block">
                <AvatarLink name={name} />
              </div>
            </div>
            {children}
          </div>
        </main>
      </div>

      <BottomNav pathname={pathname} />
    </div>
  );
}
