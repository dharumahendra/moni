import { IconArrowsExchange, IconLayoutDashboard, IconTarget, IconUser } from "@tabler/icons-react";
import { copy } from "@/lib/copy";

export type NavItem = {
  href: string;
  label: string;
  icon: typeof IconLayoutDashboard;
};

/** Navigasi utama (PRD §13): sama untuk sidebar desktop dan bottom nav mobile. */
export const mainNav: readonly NavItem[] = [
  { href: "/dashboard", label: copy.nav.dashboard, icon: IconLayoutDashboard },
  { href: "/transactions", label: copy.nav.transactions, icon: IconArrowsExchange },
  { href: "/goals", label: copy.nav.goals, icon: IconTarget },
  { href: "/profile", label: copy.nav.profile, icon: IconUser },
];

/** Menu aktif juga untuk sub-halaman, mis. /transactions/upload → Transaksi. */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Sub-halaman yang punya judul sendiri; selain ini judul = label menu aktif. */
const titleOverrides: readonly [RegExp, string][] = [
  [/^\/goals\/new$/, copy.goals.newGoal],
  [/^\/goals\/[^/]+\/edit$/, copy.goals.editTitle],
  [/^\/transactions\/new$/, copy.transactions.newTransaction],
  [/^\/transactions\/[^/]+\/edit$/, copy.transactions.editTitle],
];

/** Judul halaman di header. */
export function pageTitle(pathname: string): string | undefined {
  const override = titleOverrides.find(([pattern]) => pattern.test(pathname));
  if (override) return override[1];
  return mainNav.find((item) => isActive(pathname, item.href))?.label;
}

/** Inisial untuk avatar: "Razaqi Alkautsar" → "RA", "razaqi" → "R". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}
