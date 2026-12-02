"use client";

import Link from "next/link";
import { IconPencil, IconX } from "@tabler/icons-react";
import { Badge, Button, buttonClass } from "@/components/ui";
import { copy } from "@/lib/copy";
import { daysBetween, formatCurrency, formatDate, formatIDR, todayWIB } from "@/lib/format";
import { estimateIdr } from "@/lib/rates";
import type { ExchangeRate, Goal } from "@/types/api";
import { goalTitle } from "./goalText";

type GoalCardProps = {
  goal: Goal;
  rate?: ExchangeRate;
  onCancel: (goal: Goal) => void;
};

/** Kartu goal berbentuk tiket: sisi kiri biru (tujuan), sisi kanan rincian + aksi. */
export function GoalCard({ goal, rate, onCancel }: GoalCardProps) {
  const title = goalTitle(goal);
  const days = daysBetween(todayWIB(), goal.targetDate);
  const idr = estimateIdr(goal.targetAmount, rate);
  const editable = goal.status !== "CANCELLED";

  return (
    <article
      aria-label={title}
      className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface sm:flex-row"
    >
      <div className="flex shrink-0 flex-col justify-between gap-2 bg-linear-to-b from-ticket-from to-ticket-to p-4 text-white sm:w-52">
        <div>
          <p className="text-badge text-primary-soft">{copy.goals.ticketLabel}</p>
          <h2 className="text-[20px] leading-tight font-extrabold break-words">{title}</h2>
        </div>
        <p className="text-caption font-semibold">
          {goal.targetCurrency} · {copy.currencyNames[goal.targetCurrency]}
        </p>
      </div>

      {/* Sobekan tiket: garis putus-putus dengan dua lubang setengah lingkaran. */}
      <div aria-hidden className="relative h-0 border-t-2 border-dashed border-line sm:h-auto sm:w-0 sm:border-t-0 sm:border-l-2">
        <span className="absolute -top-2 -left-2 size-4 rounded-full bg-page" />
        <span className="absolute -top-2 -right-2 size-4 rounded-full bg-page sm:top-auto sm:right-auto sm:-bottom-2 sm:-left-2" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4">
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-caption text-muted">{copy.goals.fundsNeeded}</dt>
            <dd className="text-h3 font-semibold text-primary">
              {formatCurrency(goal.targetAmount, goal.targetCurrency)}
            </dd>
            {idr !== null && <dd className="text-caption text-muted">{copy.goals.estimate(formatIDR(idr))}</dd>}
          </div>
          <div>
            <dt className="text-caption text-muted">{copy.goals.departure}</dt>
            <dd className="font-semibold">{formatDate(goal.targetDate)}</dd>
            {goal.status === "ACTIVE" && <dd className="text-caption text-muted">{copy.goals.daysLeft(days)}</dd>}
          </div>
        </dl>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          {goal.status !== "ACTIVE" ? (
            <Badge tone={goal.status === "ACHIEVED" ? "success" : "neutral"}>{copy.goals.status[goal.status]}</Badge>
          ) : (
            <span />
          )}
          {editable && (
            <div role="group" aria-label={copy.goals.actionsLabel(title)} className="flex gap-1">
              <Link href={`/goals/${goal.id}/edit`} className={buttonClass({ variant: "ghost", size: "sm" })}>
                <IconPencil size={16} aria-hidden />
                {copy.goals.edit}
              </Link>
              <Button variant="dangerGhost" size="sm" onClick={() => onCancel(goal)}>
                <IconX size={16} aria-hidden />
                {copy.goals.cancel}
              </Button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
