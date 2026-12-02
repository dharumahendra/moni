"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconPlus } from "@tabler/icons-react";
import { buttonClass } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { Avatar } from "./Avatar";
import { activeHref, alertsNav, isActive, mainNav, pageSubtitle, pageTitle, sidebarGroups } from "./nav";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function Logo({ className }: { className?: string }) {
  return (
    <Link href="/dashboard" className={cn("flex items-center gap-2.5 rounded-lg", focusRing, className)}>
      <span
        aria-hidden
        className="flex size-9 items-center justify-center rounded-[10px] bg-linear-to-br from-primary-hover to-primary text-[20px] font-extrabold text-white"
      >
        M
      </span>
      <span className="text-[22px] font-extrabold tracking-wide text-primary">MONI</span>
    </Link>
  );
}

/** Desktop (≥ md): sidebar kiri dengan logo, tombol catat, menu berkelompok. */
function Sidebar({ pathname }: { pathname: string }) {
  const current = activeHref(pathname);
  return (
    <aside className="sticky top-0 hidden h-dvh w-65 shrink-0 flex-col gap-6 border-r border-line bg-surface px-5 py-7 md:flex">
      <Logo />
      <Link href="/transactions/new" className={buttonClass({ fullWidth: true, className: "h-11 rounded-xl" })}>
        <IconPlus size={18} aria-hidden />
        {copy.nav.newTransaction}
      </Link>
      <nav aria-label={copy.nav.mainLabel} className="flex flex-col gap-5">
        {sidebarGroups.map((group) => (
          <div key={group.label} className="flex flex-col gap-1">
            <p className="px-1 pb-1 text-[11px] font-bold tracking-widest text-muted uppercase">{group.label}</p>
            <ul className="flex flex-col gap-1">
              {group.items.map(({ href, label, icon: Icon }) => {
                const active = href === current;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-10.5 items-center gap-3 rounded-[10px] px-3 transition-colors",
                        active ? "bg-primary font-bold text-white" : "font-medium text-ink hover:bg-page",
                        focusRing,
                      )}
                    >
                      <Icon size={18} stroke={1.75} className={active ? undefined : "text-muted"} aria-hidden />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mt-auto rounded-2xl bg-lime-bg p-4 text-lime-fg">
        <p className="text-caption font-bold">{copy.nav.rateTipTitle}</p>
        <p className="mt-1.5 text-caption">{copy.nav.rateTipBody}</p>
      </div>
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
      <ul className="grid grid-cols-4 px-2">
        {mainNav.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-17 flex-col items-center justify-center gap-1 text-badge",
                  active ? "font-extrabold text-primary" : "font-semibold text-muted",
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

function BellLink({ active }: { active: boolean }) {
  const Icon = alertsNav.icon;
  return (
    <Link
      href={alertsNav.href}
      aria-label={copy.nav.alertsLabel}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex size-10 items-center justify-center rounded-xl transition-colors",
        active ? "bg-primary text-white" : "bg-page text-ink hover:bg-primary-bg",
        focusRing,
      )}
    >
      <Icon size={18} aria-hidden />
    </Link>
  );
}

/**
 * Kerangka halaman setelah login. Desktop: sidebar + bar atas (lonceng, profil) + judul. Mobile: header logo,
 * judul di atas konten, bottom nav. Dipakai di dalam `RequireAuth`, jadi `user` sudah tersedia.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const name = user?.name ?? "";
  const firstName = name.trim().split(/\s+/)[0] ?? "";
  const title = pathname === "/dashboard" && firstName ? copy.nav.welcome(firstName) : pageTitle(pathname);
  const subtitle = pageSubtitle(pathname);
  const alertsActive = pathname === alertsNav.href;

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
        <header className="sticky top-0 z-10 flex h-15 items-center justify-between gap-4 border-b border-line bg-surface px-4 md:h-18 md:justify-end md:px-8">
          <Logo className="md:hidden" />
          <div className="flex items-center gap-3">
            <BellLink active={alertsActive} />
            <Link
              href="/profile"
              aria-label={copy.nav.avatarLabel(name)}
              className={cn("flex items-center gap-2.5 rounded-full", focusRing)}
            >
              <Avatar name={name} />
              <span className="hidden text-left md:block" aria-hidden>
                <span className="block text-body leading-tight font-bold">{name}</span>
                <span className="block text-badge text-muted">{copy.nav.accountLabel}</span>
              </span>
            </Link>
          </div>
        </header>

        <main id="konten" tabIndex={-1} className="app-dots relative isolate flex-1 px-4 pt-5 pb-24 outline-none md:px-8 md:pt-8 md:pb-10">
          <div className="w-full max-w-7xl">
            {title && (
              <div className="mb-5 md:mb-6">
                <h1 className="text-[20px] leading-tight font-extrabold md:text-[26px]">{title}</h1>
                {subtitle && <p className="mt-1 text-caption text-muted md:text-body">{subtitle}</p>}
              </div>
            )}
            {children}
          </div>
        </main>
      </div>

      <BottomNav pathname={pathname} />
    </div>
  );
}
