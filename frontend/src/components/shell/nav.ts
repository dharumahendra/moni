import {
  IconArrowsExchange,
  IconBell,
  IconLayoutDashboard,
  IconTarget,
  IconUpload,
  IconUser,
} from "@tabler/icons-react";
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

export const uploadNav: NavItem = { href: "/transactions/upload", label: copy.nav.upload, icon: IconUpload };
export const alertsNav: NavItem = { href: "/alerts", label: copy.nav.alerts, icon: IconBell };

/** Menu sidebar desktop, dikelompokkan. Bottom nav mobile memakai `mainNav`. */
export const sidebarGroups: readonly { label: string; items: readonly NavItem[] }[] = [
  { label: copy.nav.groupMain, items: mainNav.slice(0, 3) },
  { label: copy.nav.groupMore, items: [uploadNav, alertsNav, mainNav[3]] },
];

/** Menu aktif juga untuk sub-halaman, mis. /goals/new → Target. */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Menu sidebar yang aktif: yang paling spesifik, supaya /transactions/upload tidak ikut menyalakan Transaksi. */
export function activeHref(pathname: string): string | undefined {
  const all = [...mainNav, uploadNav, alertsNav];
  return all
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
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
  const href = activeHref(pathname);
  return [...mainNav, uploadNav, alertsNav].find((item) => item.href === href)?.label;
}

const subtitles: readonly [RegExp, string][] = [
  [/^\/dashboard$/, copy.nav.subtitles.dashboard],
  [/^\/transactions$/, copy.nav.subtitles.transactions],
  [/^\/transactions\/new$/, copy.nav.subtitles.newTransaction],
  [/^\/transactions\/[^/]+\/edit$/, copy.nav.subtitles.editTransaction],
  [/^\/transactions\/upload$/, copy.nav.subtitles.upload],
  [/^\/goals$/, copy.nav.subtitles.goals],
  [/^\/goals\/new$/, copy.nav.subtitles.newGoal],
  [/^\/goals\/[^/]+\/edit$/, copy.nav.subtitles.editGoal],
  [/^\/alerts$/, copy.nav.subtitles.alerts],
  [/^\/profile$/, copy.nav.subtitles.profile],
];

/** Kalimat pendek di bawah judul halaman. */
export function pageSubtitle(pathname: string): string | undefined {
  return subtitles.find(([pattern]) => pattern.test(pathname))?.[1];
}

/** Inisial untuk avatar: "Razaqi Alkautsar" → "RA", "razaqi" → "R". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}
