import Link from "next/link";
import type { ReactNode } from "react";
import { IconArrowRight, IconScissors } from "@tabler/icons-react";
import { RateChangeBadge, StatusBadge, rateTrend } from "@/components/moni/badges";
import { goalTitle } from "@/components/goals/goalText";
import { CategoryIcon, transactionTone } from "@/components/transactions/categoryIcon";
import { signedAmount, transactionTitle } from "@/components/transactions/TransactionRow";
import { Button } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { burnDownMonths, type MonthTotals } from "@/lib/dashboard";
import {
  formatCurrency,
  formatDate,
  formatIDR,
  formatIDRCompact,
  formatMonth,
  formatNumber,
  formatPercent,
  monthShort,
} from "@/lib/format";
import type { BurnDownChart, GoalDashboard, RateHistory, Transaction } from "@/types/api";

const t = copy.dashboard;
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export const cardClass = "rounded-2xl border border-line bg-surface";

/** "62%" tanpa desimal berlebih. */
export function pct(value: number): string {
  return `${formatNumber(Math.round(value))}%`;
}

function clamp(value: number) {
  return Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
}

// ---------------------------------------------------------------- Kartu statistik

export type StatTone = "primary" | "lime" | "peach" | "deep";

const statIcon: Record<StatTone, string> = {
  primary: "bg-primary-bg text-primary",
  lime: "bg-lime-bg text-lime-fg",
  peach: "bg-peach-bg text-peach-fg",
  deep: "bg-primary-bg text-primary-deep",
};
const statFill: Record<StatTone, string> = {
  primary: "bg-primary",
  lime: "bg-primary",
  peach: "bg-peach",
  deep: "bg-primary-deep",
};

export function StatCard({
  label,
  shortLabel = label,
  value,
  shortValue = value,
  chip,
  chipClass = "bg-primary-bg text-primary-deep",
  icon: Icon,
  tone,
  fill,
}: {
  label: string;
  /** Label & nilai ringkas untuk kartu 2 kolom di mobile. */
  shortLabel?: string;
  value: string;
  shortValue?: string;
  chip?: string;
  chipClass?: string;
  icon: React.ComponentType<{ size?: number; stroke?: number; "aria-hidden"?: boolean }>;
  tone: StatTone;
  /** Isi garis bawah kartu, 0–100. */
  fill: number;
}) {
  return (
    <section aria-label={label} className={cn(cardClass, "flex flex-col overflow-hidden")}>
      <div className="flex flex-1 flex-col gap-1.5 px-3.5 pt-3.5 pb-3 md:gap-2.5 md:px-5 md:pt-5 md:pb-4">
        <div className="flex items-center gap-2 md:gap-3">
          <h2 className="flex-1 text-[10px] font-bold tracking-wider text-muted uppercase md:text-[11px]">
            <span className="md:hidden">{shortLabel}</span>
            <span className="max-md:hidden">{label}</span>
          </h2>
          <span
            className={cn(
              "flex shrink-0 items-center justify-center rounded-[10px] md:size-9",
              statIcon[tone],
              "max-md:bg-transparent",
            )}
          >
            <Icon size={18} stroke={1.75} aria-hidden />
          </span>
        </div>
        <p className="text-[18px] leading-tight font-extrabold md:text-[26px]">
          <span className="md:hidden">{shortValue}</span>
          <span className="max-md:hidden">{value}</span>
        </p>
        {chip && (
          <p className={cn("self-start rounded-full px-2 py-[3px] text-[11px] font-bold max-md:hidden", chipClass)}>{chip}</p>
        )}
      </div>
      <div aria-hidden className="h-1 bg-neutral-bg md:h-[5px]">
        <div className={cn("h-full", statFill[tone])} style={{ width: `${clamp(fill)}%` }} />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Tiket target utama

/** Garis sobekan tiket dengan dua lubang setengah lingkaran sewarna latar halaman. */
function TicketTear() {
  return (
    <div aria-hidden className="relative h-4">
      <span className="absolute inset-x-6 top-1/2 border-t-2 border-dashed border-white/35" />
      <span className="absolute top-0 -left-2 size-4 rounded-full bg-page" />
      <span className="absolute top-0 -right-2 size-4 rounded-full bg-page" />
    </div>
  );
}

export function GoalHero({ data }: { data: GoalDashboard }) {
  const { goal, progress, status } = data;
  const title = goalTitle(goal);
  const percentage = progress?.percentage ?? 0;
  const remaining = Number(progress?.remainingIdr ?? 0);

  return (
    <section
      aria-label={`${t.hero.label}: ${title}`}
      className="flex flex-1 flex-col overflow-hidden rounded-2xl bg-linear-to-b from-ticket-from to-ticket-to text-white"
    >
      <div className="flex flex-col gap-1.5 p-5 md:p-6">
        <div className="flex items-center gap-2">
          <p className="flex-1 text-[11px] font-bold tracking-widest text-primary-soft uppercase">{t.hero.label}</p>
          {status && <StatusBadge status={status} />}
        </div>
        <h2 className="text-[28px] leading-tight font-extrabold break-words md:text-[30px]">{title}</h2>
        <p className="text-[13px] font-medium text-primary-soft">
          {formatCurrency(goal.targetAmount, goal.targetCurrency)} · {formatDate(goal.targetDate)}
        </p>
      </div>
      <TicketTear />
      <div className="mt-auto flex flex-col gap-3 p-5 md:p-6">
        {/* Tanpa kurs (warnings RATES_UNAVAILABLE) progress null: jangan tampilkan 0% / "sudah terkumpul". */}
        {progress ? (
          <>
            <div className="flex items-end gap-3">
              <p className="flex-1 text-[34px] leading-none font-extrabold">{pct(percentage)}</p>
              <p className="text-caption font-semibold text-primary-soft">
                {remaining > 0 ? t.hero.remaining(formatIDR(remaining)) : t.hero.reached}
              </p>
            </div>
            <div
              role="progressbar"
              aria-label={t.hero.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(clamp(percentage))}
              className="h-2 overflow-hidden rounded-full bg-white/20"
            >
              <div className="h-full rounded-full bg-lime" style={{ width: `${clamp(percentage)}%` }} />
            </div>
          </>
        ) : (
          <p className="text-[13px] font-medium text-primary-soft">{t.hero.ratesUnavailable}</p>
        )}
        <Link
          href="/goals"
          className={cn(
            "flex h-[42px] items-center justify-center gap-2 rounded-xl bg-lime text-body font-bold text-primary-deep transition-opacity hover:opacity-90",
            focusRing,
            "focus-visible:outline-white",
          )}
        >
          {t.hero.open}
          <IconArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Burn-down

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn("size-2 rounded-full", className)} />
      {label}
    </span>
  );
}

function PlanTick() {
  return <span aria-hidden className="block w-3 border-t-2 border-dashed border-ink" />;
}

export function BurnDownCard({
  goal,
  chart,
  error,
  onRetry,
}: {
  goal: string;
  chart: BurnDownChart | undefined;
  error: unknown;
  onRetry: () => void;
}) {
  const months = chart ? burnDownMonths(chart) : [];
  const meta = chart?.meta;
  // Rentang dari meta, bukan dari batang (yang bisa digabung per beberapa bulan).
  const first = meta?.startDate.slice(0, 7);
  const last = meta && (meta.targetDate > meta.today ? meta.targetDate : meta.today).slice(0, 7);

  let body: ReactNode;
  if (error) {
    const noRates = error instanceof ApiError && error.code === "RATES_UNAVAILABLE";
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
        <p className="text-body text-muted">{noRates ? t.burnDown.ratesUnavailable : t.burnDown.loadError}</p>
        {!noRates && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            {copy.retry}
          </Button>
        )}
      </div>
    );
  } else if (!chart) {
    body = <div aria-hidden className="h-37.5 animate-pulse rounded-xl bg-neutral-bg motion-reduce:animate-none sm:h-50" />;
  } else {
    body = (
      <>
        <div role="img" aria-label={t.burnDown.chartLabel(goal)} className="flex h-37.5 items-end gap-1.5 sm:h-50 sm:gap-2.5">
          {months.map((m) => (
            <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
              <div className="relative flex w-full max-w-[30px] flex-1 items-end">
                <div
                  className={cn(
                    "w-full overflow-hidden rounded-t-md",
                    m.kind === "current" ? "bg-primary-deep" : m.kind === "future" ? "bg-primary-bg" : "bg-primary",
                  )}
                  style={{ height: `${Math.max(m.height, 1.5)}%` }}
                >
                  {m.kind === "current" && <div className="h-2.5 bg-lime" />}
                </div>
                {m.plannedHeight !== null && (
                  <span
                    aria-hidden
                    className="absolute -inset-x-1 border-t-2 border-dashed border-ink"
                    style={{ bottom: `${m.plannedHeight}%` }}
                  />
                )}
              </div>
              <span className={cn("text-[11px]", m.kind === "current" ? "font-bold text-primary-deep" : "font-medium text-muted")}>
                {monthShort(m.month)}
              </span>
            </div>
          ))}
        </div>

        {meta && (
          <p className={cn("text-caption", meta.projectedOnTime ? "text-success-fg" : "text-warning-fg")}>
            {meta.projectedOnTime && meta.projectedCompletionDate
              ? t.burnDown.onTime(formatDate(meta.projectedCompletionDate))
              : t.burnDown.shortfall(formatIDR(meta.projectedShortfallIdr))}
          </p>
        )}

        {/* sr-only di pembungkus: tabel mengabaikan width 1px dan melebarkan halaman di layar sempit. */}
        <div className="sr-only">
          <table>
            <caption>{t.burnDown.chartLabel(goal)}</caption>
            <thead>
              <tr>
                <th scope="col">{t.burnDown.monthCol}</th>
                <th scope="col">{t.burnDown.remainingCol}</th>
                <th scope="col">{t.burnDown.plannedCol}</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <th scope="row">{formatMonth(m.month)}</th>
                  <td>{m.kind === "future" ? t.burnDown.projectedValue(formatIDR(m.remaining)) : formatIDR(m.remaining)}</td>
                  <td>{m.planned === null ? "–" : formatIDR(m.planned)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  return (
    <section className={cn(cardClass, "flex flex-1 flex-col gap-4 p-5 md:p-6")}>
      <div className="flex flex-col gap-2">
        <div className="min-w-0">
          <h2 className="text-h3 font-bold">{t.burnDown.title}</h2>
          {first && last && (
            <p className="text-caption text-muted">
              {first === last ? `${goal}, ${formatMonth(first)}` : t.burnDown.subtitle(goal, formatMonth(first), formatMonth(last))}
            </p>
          )}
        </div>
        {chart && (
          <div aria-hidden className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-caption text-muted max-sm:hidden">
            <LegendDot className="bg-primary" label={t.burnDown.actual} />
            <LegendDot className="bg-primary-deep" label={t.burnDown.current} />
            <LegendDot className="bg-primary-bg ring-1 ring-line" label={t.burnDown.projected} />
            <span className="flex items-center gap-1.5">
              <PlanTick />
              {t.burnDown.planned}
            </span>
          </div>
        )}
      </div>
      {body}
    </section>
  );
}

// ---------------------------------------------------------------- Donat pengeluaran

export function SpendingCard({ month, totals }: { month: string; totals: MonthTotals | undefined }) {
  const expense = totals?.expense ?? 0;
  const parts = totals
    ? [
        { label: copy.categoryType.ESSENTIAL, value: totals.essential, color: "var(--color-primary)", dot: "bg-primary" },
        { label: copy.categoryType.NON_ESSENTIAL, value: totals.nonEssential, color: "var(--color-peach)", dot: "bg-peach" },
        { label: t.spending.uncategorized, value: totals.uncategorized, color: "var(--color-stable)", dot: "bg-stable" },
      ].filter((p) => p.value > 0)
    : [];

  let acc = 0;
  const stops = parts.map((p) => {
    const from = acc;
    acc += (p.value / expense) * 100;
    return `${p.color} ${from}% ${acc}%`;
  });

  return (
    <section className={cn(cardClass, "flex flex-1 flex-col gap-4 p-5 md:p-6")}>
      <div>
        <h2 className="text-h3 font-bold">{t.spending.title}</h2>
        <p className="text-caption text-muted">{formatMonth(month)}</p>
      </div>
      {expense > 0 ? (
        <>
          <div
            aria-hidden
            className="mx-auto flex size-[170px] items-center justify-center rounded-full"
            style={{ background: `conic-gradient(${stops.join(", ")})` }}
          >
            <div className="flex size-[124px] flex-col items-center justify-center rounded-full bg-surface">
              <span className="text-[20px] font-extrabold">{formatIDRCompact(expense)}</span>
              <span className="text-[11px] text-muted">{t.spending.total}</span>
            </div>
          </div>
          <ul className="flex flex-col gap-2">
            {parts.map((p) => (
              <li key={p.label} className="flex items-center gap-2 text-[13px]">
                <span aria-hidden className={cn("size-2.5 rounded-full", p.dot)} />
                <span className="flex-1 font-semibold">{p.label}</span>
                <span className="sr-only">{formatIDR(p.value)}, </span>
                <span className="font-bold">{pct((p.value / expense) * 100)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="flex flex-1 items-center justify-center py-10 text-center text-body text-muted">{t.spending.empty}</p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Target harian (kartu gelap)

export function DailyTargetCard({ data, savedToday }: { data: GoalDashboard; savedToday: number }) {
  const daily = data.dailyTarget ? Number(data.dailyTarget) : null;
  const percentage = daily && daily > 0 ? clamp((savedToday / daily) * 100) : 0;

  return (
    <section className="flex flex-1 flex-col gap-4 rounded-2xl bg-primary-deep p-5 text-white md:p-6">
      <h2 className="text-h3 font-bold">{t.daily.title}</h2>
      {daily === null ? (
        <p className="text-body text-primary-soft">{t.daily.unavailable}</p>
      ) : (
        <>
          <p className="text-[30px] leading-none font-extrabold text-lime">{formatIDR(daily)}</p>
          <p className="text-[13px] font-medium text-primary-soft">{t.daily.hint(goalTitle(data.goal))}</p>
          <p className="text-caption font-semibold text-primary-soft">
            {data.savingCapacityPerDay !== null
              ? t.daily.capacity(formatIDR(data.savingCapacityPerDay))
              : t.daily.capacityEmpty}
          </p>
          <div className="flex flex-col gap-1.5">
            <div className="flex text-caption">
              <span className="flex-1 font-semibold">{t.daily.saved(formatIDR(Math.max(0, savedToday)))}</span>
              <span className="font-bold text-primary-soft">{pct(percentage)}</span>
            </div>
            <div
              role="progressbar"
              aria-label={t.daily.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(percentage)}
              className="h-2 overflow-hidden rounded-full bg-white/15"
            >
              <div className="h-full rounded-full bg-lime" style={{ width: `${percentage}%` }} />
            </div>
          </div>
        </>
      )}
      <Link
        href="/alerts"
        className={cn(
          "mt-auto flex h-[38px] items-center gap-2 self-start rounded-full bg-lime px-[18px] text-[13px] font-bold text-primary-deep transition-opacity hover:opacity-90",
          focusRing,
          "focus-visible:outline-white",
        )}
      >
        <IconScissors size={16} aria-hidden />
        {t.daily.cutCost}
      </Link>
    </section>
  );
}

// ---------------------------------------------------------------- Kurs

type RatePrediction = NonNullable<GoalDashboard["ratePrediction"]>;

const trendStroke = { weakening: "var(--color-alert)", strengthening: "var(--color-success)", stable: "var(--color-primary)" };
const trendText = { weakening: "text-alert", strengthening: "text-success-fg", stable: "text-muted" };

/** Garis kurs harian + segmen putus-putus ke prediksi. Titik ujung dibuat di HTML supaya tetap bulat. */
function RateSparkline({ currency, history, prediction }: { currency: string; history: RateHistory; prediction: RatePrediction | null }) {
  const values = history.points.map((p) => p.idrPerUnit);
  const predicted = prediction ? Number(prediction.idrPerUnit) : null;
  const all = predicted === null ? values : [...values, predicted];
  const min = Math.min(...all);
  const span = Math.max(...all) - min || 1;
  const histWidth = predicted === null ? 100 : 84;
  const x = (i: number) => (i / (values.length - 1)) * histWidth;
  const y = (v: number) => 8 + (1 - (v - min) / span) * 84;
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join(" ");
  const last = values[values.length - 1];
  const trend = prediction ? rateTrend(prediction.changePercent) : "stable";
  const change = history.changePercent;

  const label =
    t.rate.sparklineLabel(currency, history.days, formatIDR(Math.round(values[0])), formatIDR(Math.round(last))) +
    (prediction && predicted !== null ? t.rate.sparklinePrediction(prediction.horizonDays, formatIDR(Math.round(predicted))) : "");

  return (
    <div className="mt-auto flex flex-col gap-1.5">
      <div role="img" aria-label={label} className="relative h-20">
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible">
          <path d={`${line} L${histWidth} 100 L0 100 Z`} fill="var(--color-primary-bg)" />
          <path d={line} fill="none" stroke="var(--color-primary)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {predicted !== null && (
            <path
              d={`M${histWidth} ${y(last)} L100 ${y(predicted)}`}
              fill="none"
              stroke={trendStroke[trend]}
              strokeWidth={2}
              strokeDasharray="4 3"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        <span
          aria-hidden
          className="absolute size-2 -translate-1/2 rounded-full bg-primary ring-2 ring-surface"
          style={{ left: `${histWidth}%`, top: `${y(last)}%` }}
        />
        {predicted !== null && (
          <span
            aria-hidden
            className="absolute size-2 -translate-1/2 rounded-full ring-2 ring-surface"
            style={{ left: "100%", top: `${y(predicted)}%`, background: trendStroke[trend] }}
          />
        )}
      </div>
      <div aria-hidden className="flex justify-between text-[11px] font-medium text-muted">
        <span>{formatDate(history.points[0].date, { year: undefined })}</span>
        <span>{prediction ? t.rate.predicted(prediction.horizonDays) : t.rate.today}</span>
      </div>
      {change !== null && (
        <p className={cn("text-caption font-semibold", trendText[rateTrend(change)])}>
          {t.rate.history(history.days, formatPercent(change))}
        </p>
      )}
    </div>
  );
}

/** Cadangan saat riwayat kurs belum ada: dua batang, hari ini vs prediksi. */
function RateBars({ today, prediction }: { today: number; prediction: RatePrediction }) {
  const predicted = Number(prediction.idrPerUnit);
  const trend = rateTrend(prediction.changePercent);
  const max = Math.max(today, predicted) || 1;
  const min = Math.min(today, predicted);
  // Skala mulai sedikit di bawah nilai terkecil supaya selisih kecil (biasanya < 2%) tetap terlihat.
  const height = (v: number) => 30 + ((v - min * 0.985) / (max - min * 0.985)) * 70;
  return (
    <div aria-hidden className="mt-auto flex h-20 items-end gap-3">
      {[
        { label: t.rate.today, value: today, bar: "bg-primary-bg" },
        {
          label: t.rate.predicted(prediction.horizonDays),
          value: predicted,
          bar: trend === "weakening" ? "bg-alert" : trend === "strengthening" ? "bg-success" : "bg-primary",
        },
      ].map((b) => (
        <div key={b.label} className="flex h-full flex-1 flex-col items-stretch justify-end gap-1.5">
          <div className="flex flex-1 items-end">
            <div className={cn("w-full rounded-t-md", b.bar)} style={{ height: `${height(b.value)}%` }} />
          </div>
          <span className="text-[11px] font-medium text-muted">
            {b.label} · {formatIDR(Math.round(b.value))}
          </span>
        </div>
      ))}
    </div>
  );
}

export function RateCard({
  data,
  history,
  historyLoading = false,
}: {
  data: GoalDashboard;
  history?: RateHistory;
  historyLoading?: boolean;
}) {
  const currency = data.goal.targetCurrency;
  const latest = data.latestRate;
  const prediction = data.ratePrediction;
  const today = latest ? Number(latest.idrPerUnit) : null;
  const trend = prediction ? rateTrend(prediction.changePercent) : "stable";

  return (
    <section className={cn(cardClass, "flex flex-1 flex-col gap-4 p-5 md:p-6")}>
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-h3 font-bold">{t.rate.title(currency)}</h2>
        {prediction && <RateChangeBadge changePercent={prediction.changePercent} />}
      </div>
      {today === null ? (
        <p className="text-body text-muted">{t.rate.unavailable}</p>
      ) : (
        <>
          <div>
            <p className="text-[30px] leading-none font-extrabold">{formatIDR(Math.round(today))}</p>
            {prediction && (
              <p className={cn("mt-2 text-[13px] font-semibold", trendText[trend])}>
                {t.rate.prediction(formatPercent(prediction.changePercent), prediction.horizonDays)}
              </p>
            )}
            {prediction?.fallback && <p className="mt-1 text-caption text-muted">{t.rate.fallback}</p>}
            {latest && latest.staleDays > 2 && <p className="mt-1 text-caption text-muted">{t.rate.stale(latest.staleDays)}</p>}
          </div>
          {historyLoading ? (
            <div aria-hidden className="mt-auto h-26 animate-pulse rounded-xl bg-neutral-bg motion-reduce:animate-none" />
          ) : history && history.points.length >= 2 ? (
            <RateSparkline currency={currency} history={history} prediction={prediction} />
          ) : (
            prediction && <RateBars today={today} prediction={prediction} />
          )}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Transaksi terakhir

export function RecentCard({ transactions }: { transactions: Transaction[] | undefined }) {
  return (
    <section className={cn(cardClass, "flex flex-1 flex-col gap-4 p-5 md:p-6")}>
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-h3 font-bold">{t.recent.title}</h2>
        <Link href="/transactions" className={cn("rounded text-caption font-bold text-primary hover:underline", focusRing)}>
          {t.recent.seeAll}
        </Link>
      </div>
      {transactions && transactions.length === 0 ? (
        <p className="py-6 text-center text-body text-muted">{t.recent.empty}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {(transactions ?? []).map((tx) => {
            const income = tx.type === "INCOME";
            const meta = income ? copy.transactions.income : (tx.category?.name ?? copy.transactions.noCategory);
            return (
              <li key={tx.id}>
                <Link
                  href={`/transactions/${tx.id}/edit`}
                  className={cn("-mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-page", focusRing)}
                >
                  <span
                    aria-hidden
                    className={cn("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", transactionTone(tx))}
                  >
                    <CategoryIcon name={income ? undefined : tx.category?.name} size={18} stroke={1.75} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[13px] font-bold">{transactionTitle(tx)}</span>
                    <span className="truncate text-[11px] text-muted">
                      {meta} · {formatDate(tx.date, { year: undefined })}
                    </span>
                  </span>
                  <span className={cn("shrink-0 text-[13px] font-bold whitespace-nowrap", income && "text-success-fg")}>
                    {signedAmount(tx)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
