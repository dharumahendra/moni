"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  IconArrowDownLeft,
  IconArrowUpRight,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconReceipt,
  IconScale,
} from "@tabler/icons-react";
import { Button, Card, SegmentedTabs, Select, buttonClass } from "@/components/ui";
import { useMonthTransactions } from "@/hooks/useDashboard";
import { useCategories, useTransactions } from "@/hooks/useTransactions";
import { cn } from "@/lib/cn";
import { toApiError } from "@/lib/api";
import { copy } from "@/lib/copy";
import { summarizeMonth } from "@/lib/dashboard";
import { formatDayLabel, formatIDR, formatIDRCompact, formatMonth, monthRange, shiftMonth, todayWIB } from "@/lib/format";
import type { Transaction, TransactionFilters, TransactionType } from "@/types/api";
import { TransactionRow } from "./TransactionRow";

type TypeFilter = "ALL" | TransactionType;

const typeOptions = [
  { value: "ALL" as const, label: copy.transactions.filterAll },
  { value: "EXPENSE" as const, label: copy.transactions.expense },
  { value: "INCOME" as const, label: copy.transactions.income },
];

/** Kelompokkan per tanggal; urutan dari API (terbaru dulu) dipertahankan. */
function groupByDate(items: Transaction[]): [string, Transaction[]][] {
  const groups = new Map<string, Transaction[]>();
  for (const item of items) groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
  return [...groups.entries()];
}

const iconButton =
  "flex size-[38px] items-center justify-center rounded-[10px] border border-line bg-surface text-ink transition-colors hover:bg-page disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function SummaryCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: typeof IconScale;
  tone: string;
}) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface px-4 py-3.5 md:px-5 md:py-4">
      <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", tone)}>
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-caption font-semibold text-muted">{label}</p>
        <p className="truncate text-[18px] font-extrabold">{value}</p>
      </div>
    </div>
  );
}

/** Halaman daftar transaksi: per bulan, filter jenis & kategori, dikelompokkan per tanggal. */
export function TransactionsView() {
  const thisMonth = todayWIB().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [type, setType] = useState<TypeFilter>("ALL");
  const [categoryId, setCategoryId] = useState("");
  const categories = useCategories();

  const filters = useMemo<TransactionFilters>(
    () => ({
      ...monthRange(month),
      ...(type !== "ALL" && { type }),
      // Kategori hanya ada di pengeluaran.
      ...(type !== "INCOME" && categoryId && { categoryId }),
    }),
    [month, type, categoryId],
  );
  const transactions = useTransactions(filters);
  const items = transactions.data?.pages.flatMap((page) => page.data.transactions) ?? [];
  const total = transactions.data?.pages.at(-1)?.meta.total ?? 0;
  const filtered = type !== "ALL" || Boolean(filters.categoryId);
  const monthTx = useMonthTransactions(month);
  const totals = monthTx.data ? summarizeMonth(monthTx.data.transactions) : undefined;
  const money = (value: number | undefined) => (value === undefined ? "–" : formatIDR(value));

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <div className="flex flex-wrap items-center gap-3 md:gap-4">
        <div role="group" aria-label={copy.transactions.periodLabel} className="flex w-full items-center gap-2 sm:w-auto">
          <button type="button" className={iconButton} aria-label={copy.transactions.prevMonth} onClick={() => setMonth(shiftMonth(month, -1))}>
            <IconChevronLeft size={18} aria-hidden />
          </button>
          <p aria-live="polite" className="flex-1 text-center font-bold sm:w-[150px] sm:flex-none">
            {formatMonth(month)}
          </p>
          <button
            type="button"
            className={iconButton}
            aria-label={copy.transactions.nextMonth}
            disabled={month >= thisMonth}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <IconChevronRight size={18} aria-hidden />
          </button>
        </div>
        <SegmentedTabs
          label={copy.transactions.typeFilterLabel}
          options={typeOptions}
          value={type}
          onChange={setType}
          className="w-full sm:w-auto"
        />
        <span className="hidden flex-1 lg:block" />
        {type !== "INCOME" && (
          <div className="w-full sm:w-[220px]">
            <Select
              aria-label={copy.transactions.categoryFilter}
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">{copy.transactions.allCategories}</option>
              {categories.data?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <Link href="/transactions/new" className={buttonClass({ className: "h-[42px] rounded-xl font-bold max-sm:hidden" })}>
          <IconPlus size={18} aria-hidden />
          {copy.transactions.newTransaction}
        </Link>
      </div>

      <section
        aria-label={copy.transactions.summaryLabel(formatMonth(month))}
        className="grid grid-cols-3 gap-3 rounded-[14px] border border-line bg-surface p-4 sm:hidden"
      >
        {[
          { label: copy.transactions.income, value: totals?.income, tone: "text-success-fg" },
          { label: copy.transactions.expense, value: totals?.expense, tone: "text-alert" },
          { label: copy.transactions.difference, value: totals && totals.income - totals.expense, tone: "text-primary" },
        ].map((item) => (
          <div key={item.label} className="min-w-0">
            <p className="text-[10px] font-semibold text-muted">{item.label}</p>
            <p className={cn("truncate text-body font-extrabold", item.tone)}>
              {item.value === undefined ? "–" : `${item.value < 0 ? "−" : ""}${formatIDRCompact(Math.abs(item.value))}`}
            </p>
          </div>
        ))}
      </section>
      <section aria-label={copy.transactions.summaryLabel(formatMonth(month))} className="grid grid-cols-3 gap-3 max-sm:hidden md:gap-5">
        <SummaryCard label={copy.transactions.income} value={money(totals?.income)} icon={IconArrowDownLeft} tone="bg-primary-bg text-primary" />
        <SummaryCard label={copy.transactions.expense} value={money(totals?.expense)} icon={IconArrowUpRight} tone="bg-peach-bg text-peach-fg" />
        <SummaryCard
          label={copy.transactions.difference}
          value={totals ? `${totals.income - totals.expense < 0 ? "−" : ""}${formatIDR(Math.abs(totals.income - totals.expense))}` : "–"}
          icon={IconScale}
          tone="bg-lime-bg text-lime-fg"
        />
      </section>

      {transactions.isPending ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">{copy.transactions.loading}</span>
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-17 animate-pulse rounded-2xl border border-line bg-surface" />
          ))}
        </div>
      ) : transactions.isError ? (
        <Card className="flex flex-col items-start gap-3">
          <p role="alert" className="text-alert-fg">
            {copy.transactions.loadError} {toApiError(transactions.error).message}
          </p>
          <Button variant="secondary" size="sm" onClick={() => transactions.refetch()}>
            {copy.retry}
          </Button>
        </Card>
      ) : items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-page text-primary">
            <IconReceipt size={24} aria-hidden />
          </span>
          <p className="text-muted">
            {filtered ? copy.transactions.emptyFiltered : copy.transactions.emptyMonth(formatMonth(month))}
          </p>
          {!filtered && (
            <Link href="/transactions/new" className={buttonClass({ className: "mt-1 max-sm:hidden" })}>
              {copy.transactions.newTransaction}
            </Link>
          )}
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-4">
            {groupByDate(items).map(([date, group]) => (
              <section key={date} aria-label={formatDayLabel(date)}>
                <h2 className="mb-2 text-caption font-bold text-muted">{formatDayLabel(date)}</h2>
                <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                  {group.map((transaction) => (
                    <li key={transaction.id}>
                      <TransactionRow transaction={transaction} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="flex flex-col items-center gap-2 pb-2">
            <p className="text-caption text-muted">{copy.transactions.shownOf(items.length, total)}</p>
            {transactions.hasNextPage && (
              <Button
                variant="secondary"
                size="sm"
                loading={transactions.isFetchingNextPage}
                loadingLabel={copy.transactions.loadingMore}
                onClick={() => transactions.fetchNextPage()}
              >
                {copy.transactions.loadMore}
              </Button>
            )}
          </div>
        </>
      )}

      <Link href="/transactions/new" className={buttonClass({ fullWidth: true, className: "h-[46px] rounded-xl font-bold sm:hidden" })}>
        <IconPlus size={18} aria-hidden />
        {copy.transactions.newTransaction}
      </Link>
    </div>
  );
}
