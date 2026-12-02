"use client";

import { useState } from "react";
import Link from "next/link";
import {
  IconAlertTriangle,
  IconBellOff,
  IconCheck,
  IconInfoCircle,
  IconReceipt,
  IconTrendingDown,
  type Icon,
} from "@tabler/icons-react";
import { Button, SegmentedTabs } from "@/components/ui";
import { useAlerts, useMarkAlertRead } from "@/hooks/useAlerts";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { daysBetween, formatDate, formatIDR, todayWIB } from "@/lib/format";
import type { Alert } from "@/types/api";

type Filter = "all" | "unread";

type Tone = { stripe: string; icon: string; tag: string; Icon: Icon };

/** Warna per tipe (moni-design.pen): kurs = alert, target = warning, pengeluaran = peach. Tipe lain netral. */
const tones: Record<string, Tone> = {
  RATE_WEAKENING: { stripe: "bg-alert", icon: "bg-alert-bg text-alert-fg", tag: "bg-alert-bg text-alert-fg", Icon: IconTrendingDown },
  DEFICIT_RISK: { stripe: "bg-warning", icon: "bg-warning-bg text-warning-fg", tag: "bg-warning-bg text-warning-fg", Icon: IconAlertTriangle },
  OVERSPENDING: { stripe: "bg-peach", icon: "bg-peach-bg text-peach-fg", tag: "bg-neutral-bg text-neutral-fg", Icon: IconReceipt },
};
const fallbackTone: Tone = { stripe: "bg-stable", icon: "bg-primary-bg text-primary", tag: "bg-neutral-bg text-neutral-fg", Icon: IconInfoCircle };

const timeWIB = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const dateWIB = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" });

/** "Hari ini, 08.10", "Kemarin, 20.30", atau "20 Nov 2026" (WIB). */
export function formatAlertTime(iso: string, today: string = todayWIB()): string {
  const date = new Date(iso);
  const diff = daysBetween(dateWIB.format(date), today);
  if (diff === 0) return copy.alerts.today(timeWIB.format(date));
  if (diff === 1) return copy.alerts.yesterday(timeWIB.format(date));
  return formatDate(iso);
}

const focusRing = "rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** Halaman Peringatan (FR-10/11): daftar alert, filter belum dibaca, rekomendasi potong biaya, tandai dibaca. */
export function AlertsView() {
  const [filter, setFilter] = useState<Filter>("all");
  const alerts = useAlerts(filter === "unread");
  const t = copy.alerts;

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <SegmentedTabs
        label={t.filterLabel}
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: t.filterAll },
          { value: "unread", label: t.filterUnread },
        ]}
        className="md:self-start"
      />

      {alerts.isPending ? (
        <div role="status" className="flex flex-col gap-3">
          <span className="sr-only">{copy.goals.loading}</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl border border-line bg-surface" />
          ))}
        </div>
      ) : alerts.isError ? (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-5">
          <p role="alert" className="flex-1 text-caption text-alert-fg">
            {t.loadError}
          </p>
          <Button variant="secondary" size="sm" onClick={() => alerts.refetch()}>
            {copy.retry}
          </Button>
        </div>
      ) : alerts.data.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-10 text-center">
          <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-primary-bg text-primary">
            <IconBellOff size={22} />
          </span>
          <p className="max-w-sm text-body text-muted">{filter === "unread" ? t.emptyUnread : t.empty}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {alerts.data.map((alert) => (
            <li key={alert.id}>
              <AlertCard alert={alert} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AlertCard({ alert }: { alert: Alert }) {
  const t = copy.alerts;
  const [showCuts, setShowCuts] = useState(false);
  const markRead = useMarkAlertRead();
  const type = t.types[alert.type] ?? t.fallbackType;
  const tone = tones[alert.type] ?? fallbackTone;
  const cuts = alert.recommendations;
  const total = cuts.reduce((sum, cut) => sum + Number(cut.cutAmount), 0);
  const cutsId = `cuts-${alert.id}`;

  const action =
    cuts.length > 0 ? (
      <button
        type="button"
        aria-expanded={showCuts}
        aria-controls={cutsId}
        onClick={() => setShowCuts((v) => !v)}
        className={cn("text-[12px] font-bold text-primary hover:underline md:text-[13px]", focusRing)}
      >
        {showCuts ? t.hideCuts : t.cutCosts}
      </button>
    ) : (
      <Link
        href={alert.type === "OVERSPENDING" ? "/transactions" : "/goals"}
        className={cn("text-[12px] font-bold text-primary hover:underline md:text-[13px]", focusRing)}
      >
        {alert.type === "OVERSPENDING" ? t.viewTransactions : t.viewGoal}
      </Link>
    );

  const tag = <span className={cn("rounded-full px-2 py-[3px] text-[11px] font-bold", tone.tag)}>{type.tag}</span>;
  const time = (
    <time dateTime={alert.date} className="text-[11px] font-medium text-muted">
      {formatAlertTime(alert.date)}
    </time>
  );

  return (
    <article
      aria-labelledby={`alert-${alert.id}`}
      className={cn("relative overflow-hidden rounded-[14px] border border-line bg-surface md:rounded-2xl", !alert.isRead && "border-primary/40")}
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[5px]", tone.stripe)} />
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2 py-4 pr-4 pl-[21px] md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-x-4 md:gap-y-1 md:py-[18px] md:pr-5 md:pl-[25px]">
        <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px] md:row-span-2 md:size-11 md:rounded-xl", tone.icon)}>
          <tone.Icon size={20} />
        </span>
        <div className="flex min-w-0 items-center gap-2.5 md:self-end">
          <h2 id={`alert-${alert.id}`} className="text-body font-bold md:text-[15px]">
            {type.title}
            {!alert.isRead && <UnreadDot />}
          </h2>
          <span className="max-md:hidden">{tag}</span>
        </div>
        <p className="col-span-2 text-caption font-medium text-muted md:col-span-1 md:col-start-2 md:row-start-2 md:self-start md:text-[13px]">
          {alert.message}
        </p>
        <div className="col-span-2 flex items-center gap-2 md:col-span-1 md:col-start-3 md:row-span-2 md:row-start-1 md:flex-col md:items-end md:gap-1.5">
          <span className="md:hidden">{tag}</span>
          {time}
          <span className="flex-1 md:hidden" />
          <div className="flex items-center gap-3">
            {!alert.isRead && (
              <button
                type="button"
                onClick={() => markRead.mutate(alert.id)}
                disabled={markRead.isPending}
                aria-label={t.markReadLabel(type.title)}
                title={t.markRead}
                className={cn("flex items-center gap-1 text-[12px] font-bold text-muted hover:text-ink disabled:opacity-50 md:text-[13px]", focusRing)}
              >
                <IconCheck size={14} aria-hidden />
                <span className="max-sm:sr-only">{t.markRead}</span>
              </button>
            )}
            {action}
          </div>
        </div>
      </div>

      {cuts.length > 0 && (
        <div id={cutsId} hidden={!showCuts} className="border-t border-line bg-page/60 py-4 pr-4 pl-[21px] md:pr-5 md:pl-[85px]">
          <p className="text-caption font-bold text-muted">{t.cutsTitle}</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {cuts.map((cut) => (
              <li key={cut.id} className="flex items-center gap-3 text-body">
                <span className="min-w-0 flex-1 truncate">{cut.categoryName ?? t.uncategorized}</span>
                <span className="font-bold">{t.perMonth(formatIDR(cut.cutAmount))}</span>
              </li>
            ))}
          </ul>
          {cuts.length > 1 && (
            <p className="mt-2 flex items-center gap-3 border-t border-line pt-2 text-body font-bold">
              <span className="flex-1">{t.cutsTotal}</span>
              <span className="text-success-fg">{t.perMonth(formatIDR(total))}</span>
            </p>
          )}
        </div>
      )}
    </article>
  );
}

function UnreadDot() {
  return (
    <span className="ml-1.5 inline-block size-2 rounded-full bg-primary align-middle">
      <span className="sr-only">{` (${copy.alerts.unread})`}</span>
    </span>
  );
}
