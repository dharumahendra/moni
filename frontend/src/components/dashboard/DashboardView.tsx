"use client";

import Link from "next/link";
import { IconCalendarEvent, IconPigMoney, IconReceipt, IconTarget } from "@tabler/icons-react";
import { goalTitle } from "@/components/goals/goalText";
import { Banner, Button, buttonClass } from "@/components/ui";
import { useBurnDownChart, useGoalDashboard, useMonthTransactions, useRecentTransactions } from "@/hooks/useDashboard";
import { useRateHistory } from "@/hooks/useExchangeRates";
import { useGoals } from "@/hooks/useGoals";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { summarizeMonth } from "@/lib/dashboard";
import { daysBetween, formatDate, formatIDR, formatIDRCompact, todayWIB } from "@/lib/format";
import type { Goal } from "@/types/api";
import { BurnDownCard, DailyTargetCard, GoalHero, RateCard, RecentCard, SpendingCard, StatCard, cardClass, pct } from "./parts";

const t = copy.dashboard;

function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-2xl bg-neutral-bg motion-reduce:animate-none", className)} />;
}

function EmptyGoals() {
  return (
    <section className={cn(cardClass, "flex flex-col items-start gap-3 p-6")}>
      <h2 className="text-h3 font-bold">{t.empty.title}</h2>
      <p className="max-w-prose text-body text-muted">{t.empty.body}</p>
      <Link href="/goals/new" className={buttonClass()}>
        {t.empty.action}
      </Link>
    </section>
  );
}

/** Target utama = target aktif dengan tanggal berangkat terdekat (daftar dari API sudah berurutan). */
function primaryGoal(goals: Goal[] | undefined): Goal | undefined {
  return goals?.find((g) => g.status === "ACTIVE");
}

export function DashboardView() {
  const today = todayWIB();
  const month = today.slice(0, 7);
  const goals = useGoals("open");
  const goal = primaryGoal(goals.data);
  const dashboard = useGoalDashboard(goal?.id);
  const burnDown = useBurnDownChart(goal?.id);
  const rateHistory = useRateHistory(goal?.targetCurrency);
  const monthTx = useMonthTransactions(month);
  const recent = useRecentTransactions();

  if (goals.isError) {
    return (
      <Banner
        title={t.loadError}
        action={
          <Button size="sm" variant="secondary" onClick={() => void goals.refetch()}>
            {copy.retry}
          </Button>
        }
      />
    );
  }

  const totals = monthTx.data ? summarizeMonth(monthTx.data.transactions) : undefined;
  const todayNet = (monthTx.data?.transactions ?? [])
    .filter((tx) => tx.date === today)
    .reduce((sum, tx) => sum + (tx.type === "INCOME" ? 1 : -1) * Number(tx.amount), 0);

  const active = goals.data?.filter((g) => g.status === "ACTIVE") ?? [];
  const achieved = goals.data?.filter((g) => g.status === "ACHIEVED").length ?? 0;
  const data = dashboard.data;
  const progress = data?.progress;
  const daysLeft = data?.daysRemaining ?? (goal ? Math.max(0, daysBetween(today, goal.targetDate)) : null);
  const totalDays = goal ? Math.max(1, daysBetween(goal.createdAt.slice(0, 10), goal.targetDate)) : 1;
  const loadingGoal = goals.isPending || (goal && dashboard.isPending);

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      {data && data.activeAlerts.length > 0 && (
        <Banner
          tone={data.status === "DEFICIT" ? "alert" : "warning"}
          title={data.activeAlerts[0].message}
          action={
            <Link href="/alerts" className={buttonClass({ size: "sm", variant: "secondary" })}>
              {copy.nav.alerts}
            </Link>
          }
        />
      )}

      <div className="grid grid-cols-2 gap-3 md:gap-5 xl:grid-cols-4">
        <StatCard
          label={t.stats.saved}
          shortLabel={t.stats.savedShort}
          value={progress ? formatIDR(progress.collectedIdr) : "–"}
          shortValue={progress ? formatIDRCompact(progress.collectedIdr) : "–"}
          chip={progress ? t.stats.savedChip(pct(progress.percentage)) : undefined}
          icon={IconPigMoney}
          tone="primary"
          fill={progress?.percentage ?? 0}
        />
        <StatCard
          label={t.stats.activeGoals}
          value={goals.data ? String(active.length) : "–"}
          chip={goals.data ? (achieved > 0 ? t.stats.achievedChip(achieved) : t.stats.noneAchieved) : undefined}
          chipClass={achieved > 0 ? "bg-success-bg text-success-fg" : undefined}
          icon={IconTarget}
          tone="lime"
          fill={active.length + achieved > 0 ? (achieved / (active.length + achieved)) * 100 : 0}
        />
        <StatCard
          label={t.stats.spending}
          shortLabel={t.stats.spendingShort}
          value={totals ? formatIDR(totals.expense) : "–"}
          shortValue={totals ? formatIDRCompact(totals.expense) : "–"}
          chip={totals ? (totals.income > 0 ? t.stats.spendingChip(pct((totals.expense / totals.income) * 100)) : t.stats.noIncome) : undefined}
          chipClass={totals && totals.income > 0 && totals.expense > totals.income ? "bg-alert-bg text-alert-fg" : "bg-peach-bg text-peach-fg"}
          icon={IconReceipt}
          tone="peach"
          fill={totals && totals.income > 0 ? (totals.expense / totals.income) * 100 : 0}
        />
        <StatCard
          label={t.stats.daysLeft}
          shortLabel={t.stats.daysLeftShort}
          value={daysLeft !== null ? t.stats.days(daysLeft) : "–"}
          chip={goal ? formatDate(goal.targetDate) : t.stats.noGoal}
          chipClass="bg-warning-bg text-warning-fg"
          icon={IconCalendarEvent}
          tone="deep"
          fill={daysLeft !== null ? 100 - (daysLeft / totalDays) * 100 : 0}
        />
      </div>

      {loadingGoal ? (
        <div className="grid gap-5 lg:grid-cols-[300px_1fr] xl:grid-cols-[300px_1fr_300px]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
          <Skeleton className="hidden h-80 xl:block" />
        </div>
      ) : !goal ? (
        <EmptyGoals />
      ) : dashboard.isError ? (
        <Banner
          title={t.goalError}
          action={
            <Button size="sm" variant="secondary" onClick={() => void dashboard.refetch()}>
              {copy.retry}
            </Button>
          }
        />
      ) : (
        data && (
          <>
            {/* Di bawah lg kedua grid "dibuka" (contents) supaya urutan mobile mengikuti desain lewat `order`. */}
            <div className="grid gap-5 max-lg:contents lg:grid-cols-[300px_1fr] xl:grid-cols-[300px_1fr_300px]">
              <div className="flex flex-col max-lg:order-1">
                <GoalHero data={data} />
              </div>
              <div className="flex flex-col max-lg:order-3">
                <BurnDownCard
                goal={goalTitle(goal)}
                chart={burnDown.data}
                error={burnDown.error}
                onRetry={() => void burnDown.refetch()}
                />
              </div>
              <div className="flex flex-col max-lg:order-5 lg:col-span-2 xl:col-span-1">
                <SpendingCard month={month} totals={totals} />
              </div>
            </div>
            <div className="grid gap-5 max-lg:contents lg:grid-cols-2 xl:grid-cols-[340px_340px_1fr]">
              <div className="flex flex-col max-lg:order-2">
                <DailyTargetCard data={data} savedToday={todayNet} />
              </div>
              <div className="flex flex-col max-lg:order-6">
                <RateCard data={data} history={rateHistory.data} historyLoading={rateHistory.isPending} />
              </div>
              <div className="flex flex-col max-lg:order-4 lg:col-span-2 xl:col-span-1">
                <RecentCard transactions={recent.data} />
              </div>
            </div>
          </>
        )
      )}

      {!goal && !goals.isPending && (
        <div className="grid gap-5 lg:grid-cols-2">
          <SpendingCard month={month} totals={totals} />
          <RecentCard transactions={recent.data} />
        </div>
      )}
    </div>
  );
}
