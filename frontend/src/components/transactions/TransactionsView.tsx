"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { IconChevronLeft, IconChevronRight, IconPlus, IconReceipt } from "@tabler/icons-react";
import { Button, Card, SegmentedTabs, Select, buttonClass } from "@/components/ui";
import { useCategories, useTransactions } from "@/hooks/useTransactions";
import { toApiError } from "@/lib/api";
import { copy } from "@/lib/copy";
import { formatDayLabel, formatMonth, monthRange, shiftMonth, todayWIB } from "@/lib/format";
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
  "flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-page disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary";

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

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={copy.transactions.periodLabel} className="flex items-center gap-2">
          <button type="button" className={iconButton} aria-label={copy.transactions.prevMonth} onClick={() => setMonth(shiftMonth(month, -1))}>
            <IconChevronLeft size={18} aria-hidden />
          </button>
          <p aria-live="polite" className="min-w-36 text-center font-bold">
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
        <Link href="/transactions/new" className={buttonClass({ className: "w-full sm:w-auto" })}>
          <IconPlus size={18} aria-hidden />
          {copy.transactions.newTransaction}
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <SegmentedTabs
          label={copy.transactions.typeFilterLabel}
          options={typeOptions}
          value={type}
          onChange={setType}
          className="sm:w-80"
        />
        {type !== "INCOME" && (
          <div className="sm:w-56">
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
      </div>

      {transactions.isPending ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">{copy.transactions.loading}</span>
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-16 animate-pulse rounded-xl border border-line bg-surface" />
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
            <Link href="/transactions/new" className={buttonClass({ className: "mt-1" })}>
              {copy.transactions.newTransaction}
            </Link>
          )}
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-4">
            {groupByDate(items).map(([date, group]) => (
              <section key={date} aria-label={formatDayLabel(date)}>
                <h2 className="mb-2 text-caption font-semibold text-muted">{formatDayLabel(date)}</h2>
                <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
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
    </div>
  );
}
