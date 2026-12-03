"use client";

import Link from "next/link";
import { IconPlus, IconHourglass } from "@tabler/icons-react";
import { StatusBadge } from "@/components/moni/badges";
import { Badge } from "@/components/ui";
import { useGoalDashboard } from "@/hooks/useDashboard";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { daysBetween, formatCurrency, formatDate, formatIDR, formatNumber, todayWIB } from "@/lib/format";
import { estimateIdr } from "@/lib/rates";
import type { ExchangeRate, Goal, SavingStatus } from "@/types/api";
import { goalTitle } from "./goalText";

type GoalCardProps = {
  goal: Goal;
  rate?: ExchangeRate;
  onCancel: (goal: Goal) => void;
};

const fillByStatus: Record<SavingStatus, string> = {
  ON_TRACK: "bg-primary",
  AT_RISK: "bg-warning",
  DEFICIT: "bg-alert",
};

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/**
 * Kartu target berbentuk tiket (moni-design.pen): stub biru (tujuan, mata uang), rincian nominal, status, progres
 * tabungan, dan aksi. Status & progres diambil dari dashboard target, hanya untuk target aktif.
 */
export function GoalCard({ goal, rate, onCancel }: GoalCardProps) {
  const title = goalTitle(goal);
  const active = goal.status === "ACTIVE";
  const dashboard = useGoalDashboard(active ? goal.id : undefined);
  const data = dashboard.data;
  const achieved = goal.status === "ACHIEVED" || data?.goal.status === "ACHIEVED";
  const progress = data?.progress;
  const percentage = achieved ? 100 : (progress?.percentage ?? 0);
  const idr = progress ? Number(progress.targetIdr) : estimateIdr(goal.targetAmount, rate);
  const days = daysBetween(todayWIB(), goal.targetDate);
  const editable = goal.status !== "CANCELLED";
  const fill = achieved ? "bg-success" : data?.status ? fillByStatus[data.status] : "bg-primary";

  return (
    <article
      aria-label={title}
      className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface sm:min-h-50 sm:flex-row"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 bg-linear-to-b from-ticket-from to-ticket-to px-5 py-4 text-white sm:w-[150px] sm:flex-col sm:items-start sm:justify-center sm:gap-1.5 sm:p-5">
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-widest text-primary-soft uppercase">{copy.goals.ticketLabel}</p>
          <h2 className="text-[22px] leading-tight font-extrabold break-words">{title}</h2>
        </div>
        <span
          title={copy.currencyNames[goal.targetCurrency]}
          className="shrink-0 rounded-full bg-white/20 px-2.5 py-[3px] text-[11px] font-bold"
        >
          {goal.targetCurrency}
        </span>
      </div>

      {/* Lubang sobekan tiket di garis sambungan stub dan rincian. */}
      <span aria-hidden className="absolute -top-2 left-[142px] hidden size-4 rounded-full bg-page sm:block" />
      <span aria-hidden className="absolute -bottom-2 left-[142px] hidden size-4 rounded-full bg-page sm:block" />

      <div className="flex min-w-0 flex-1 flex-col gap-2.5 px-5 pt-5 pb-4 sm:pl-6">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-[20px] font-extrabold">
            {formatCurrency(goal.targetAmount, goal.targetCurrency)}
          </p>
          {achieved ? (
            <Badge tone="success">{copy.goals.status.ACHIEVED}</Badge>
          ) : goal.status === "CANCELLED" ? (
            <Badge tone="neutral">{copy.goals.status.CANCELLED}</Badge>
          ) : (
            data?.status && <StatusBadge status={data.status} />
          )}
        </div>
        {idr !== null && (
          <p className="text-caption font-medium text-muted" title={copy.goals.estimateLabel}>
            {copy.goals.estimateShort(formatIDR(idr))}
          </p>
        )}

        {active && dashboard.isPending && (
          <div role="status" className="flex flex-col gap-1.5">
            <span className="sr-only">{copy.goals.progressLoading}</span>
            <div aria-hidden className="h-2 animate-pulse rounded-full bg-neutral-bg motion-reduce:animate-none" />
            <div aria-hidden className="h-4 w-28 animate-pulse rounded bg-neutral-bg motion-reduce:animate-none" />
          </div>
        )}
        {active && !dashboard.isPending && (
          <div className="flex flex-col gap-1.5">
            <div
              role="progressbar"
              aria-label={copy.goals.progressLabel(title)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(percentage)}
              className="h-2 overflow-hidden rounded-full bg-neutral-bg"
            >
              <div className={cn("h-full rounded-full transition-[width]", fill)} style={{ width: `${percentage}%` }} />
            </div>
            <div className="flex items-center gap-2 text-caption">
              <span className="font-extrabold">{formatNumber(Math.round(percentage))}%</span>
              <span className="flex-1" />
              {progress && (
                <span className="truncate font-medium text-muted">
                  {copy.goals.collected(formatIDR(progress.collectedIdr))}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1">
          <p className="flex min-w-0 flex-1 items-center gap-1 text-caption font-medium text-muted">
            <IconHourglass size={14} aria-hidden className="shrink-0" />
            <span className="truncate">
              {achieved
                ? copy.goals.doneOn(formatDate(goal.targetDate))
                : copy.goals.when(copy.goals.daysLeft(days), formatDate(goal.targetDate))}
            </span>
          </p>
          {editable && (
            <div role="group" aria-label={copy.goals.actionsLabel(title)} className="flex gap-2.5">
              <Link
                href={`/goals/${goal.id}/edit`}
                className={cn("rounded text-[13px] font-bold text-primary hover:underline", focusRing)}
              >
                {copy.goals.edit}
              </Link>
              <button
                type="button"
                onClick={() => onCancel(goal)}
                className={cn("rounded text-[13px] font-bold text-alert hover:underline", focusRing)}
              >
                {copy.goals.cancel}
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/** Kartu ajakan di akhir daftar target. */
export function AddGoalCard() {
  return (
    <Link
      href="/goals/new"
      className={cn(
        "flex h-full min-h-40 flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-primary/60 p-5 text-center transition-colors hover:bg-primary-bg/50 sm:min-h-50",
        focusRing,
      )}
    >
      <span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-lime-bg text-lime-fg">
        <IconPlus size={22} />
      </span>
      <span className="text-body font-bold text-primary">{copy.goals.addTitle}</span>
      <span className="text-caption font-medium text-muted">{copy.goals.addHint}</span>
    </Link>
  );
}
