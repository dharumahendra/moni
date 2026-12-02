"use client";

import { useState } from "react";
import Link from "next/link";
import { IconPlus, IconPlaneDeparture } from "@tabler/icons-react";
import { Button, Card, ConfirmDialog, SegmentedTabs, buttonClass } from "@/components/ui";
import { useLatestRates } from "@/hooks/useExchangeRates";
import { type GoalListFilter, useCancelGoal, useGoals } from "@/hooks/useGoals";
import { toApiError } from "@/lib/api";
import { copy } from "@/lib/copy";
import type { Goal } from "@/types/api";
import { AddGoalCard, GoalCard } from "./GoalCard";
import { goalTitle } from "./goalText";

const filters = [
  { value: "open" as const, label: copy.goals.filterOpen },
  { value: "CANCELLED" as const, label: copy.goals.filterCancelled },
];

/** Halaman daftar Target: filter berjalan/dibatalkan, kartu tiket, batalkan dengan konfirmasi. */
export function GoalsView() {
  const [filter, setFilter] = useState<GoalListFilter>("open");
  const goals = useGoals(filter);
  const rates = useLatestRates();
  const cancelGoal = useCancelGoal();
  const [toCancel, setToCancel] = useState<Goal | null>(null);

  function closeDialog() {
    setToCancel(null);
    cancelGoal.reset();
  }

  async function confirmCancel() {
    if (!toCancel) return;
    try {
      await cancelGoal.mutateAsync(toCancel.id);
      closeDialog();
    } catch {
      // Pesan error tampil di dialog lewat cancelGoal.error.
    }
  }

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          label={copy.goals.filterLabel}
          options={filters}
          value={filter}
          onChange={setFilter}
          className="w-full sm:w-auto"
        />
        <Link href="/goals/new" className={buttonClass({ className: "h-[42px] w-full rounded-xl font-bold sm:w-auto" })}>
          <IconPlus size={18} aria-hidden />
          {copy.goals.newGoal}
        </Link>
      </div>

      {goals.isPending ? (
        <div role="status" className="grid gap-4 lg:grid-cols-2 lg:gap-5">
          <span className="sr-only">{copy.goals.loading}</span>
          {[0, 1].map((key) => (
            <div key={key} className="h-50 animate-pulse rounded-2xl border border-line bg-surface" />
          ))}
        </div>
      ) : goals.isError ? (
        <Card className="flex flex-col items-start gap-3">
          <p role="alert" className="text-alert-fg">
            {copy.goals.loadError} {toApiError(goals.error).message}
          </p>
          <Button variant="secondary" size="sm" onClick={() => goals.refetch()}>
            {copy.retry}
          </Button>
        </Card>
      ) : goals.data.length === 0 ? (
        filter === "open" ? (
          <Card className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-page text-primary">
              <IconPlaneDeparture size={24} aria-hidden />
            </span>
            <h2 className="text-h3 font-bold">{copy.goals.emptyTitle}</h2>
            <p className="max-w-sm text-muted">{copy.goals.emptyBody}</p>
            <Link href="/goals/new" className={buttonClass({ className: "mt-2" })}>
              {copy.goals.emptyCta}
            </Link>
          </Card>
        ) : (
          <Card>
            <p className="text-muted">{copy.goals.emptyCancelled}</p>
          </Card>
        )
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2 lg:gap-5">
          {goals.data.map((goal) => (
            <li key={goal.id}>
              <GoalCard goal={goal} rate={rates.data?.get(goal.targetCurrency)} onCancel={setToCancel} />
            </li>
          ))}
          {filter === "open" && (
            <li className="max-sm:hidden">
              <AddGoalCard />
            </li>
          )}
        </ul>
      )}

      <ConfirmDialog
        open={toCancel !== null}
        title={toCancel ? copy.goals.cancelTitle(goalTitle(toCancel)) : ""}
        description={copy.goals.cancelDescription}
        confirmLabel={copy.goals.cancelConfirm}
        cancelLabel={copy.goals.cancelBack}
        loading={cancelGoal.isPending}
        loadingLabel={copy.goals.cancelling}
        error={cancelGoal.error ? toApiError(cancelGoal.error).message : null}
        tone="danger"
        onConfirm={confirmCancel}
        onCancel={closeDialog}
      />
    </div>
  );
}
