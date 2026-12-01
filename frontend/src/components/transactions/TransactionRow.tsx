import Link from "next/link";
import { IconArrowDownLeft } from "@tabler/icons-react";
import { CategoryTypeBadge } from "@/components/moni/badges";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { formatIDR } from "@/lib/format";
import type { Transaction } from "@/types/api";
import { CategoryIcon } from "./categoryIcon";

/** Judul baris: deskripsi, lalu nama kategori, lalu jenis transaksi. */
export function transactionTitle(t: Transaction): string {
  return t.description?.trim() || t.category?.name || (t.type === "INCOME" ? copy.transactions.income : copy.transactions.expense);
}

/** "−Rp 35.000" (pengeluaran) / "+Rp 5.000.000" (pemasukan). */
export function signedAmount(t: Transaction): string {
  return `${t.type === "INCOME" ? "+" : "−"}${formatIDR(t.amount)}`;
}

/** Satu baris transaksi; klik untuk mengubah. */
export function TransactionRow({ transaction: t }: { transaction: Transaction }) {
  const income = t.type === "INCOME";

  return (
    <Link
      href={`/transactions/${t.id}/edit`}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-page focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-secondary"
    >
      <span
        aria-hidden
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          income ? "bg-success-bg text-success-fg" : "bg-page text-primary",
        )}
      >
        {income ? (
          <IconArrowDownLeft size={20} stroke={1.75} />
        ) : (
          <CategoryIcon name={t.category?.name} size={20} stroke={1.75} />
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-semibold">{transactionTitle(t)}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-caption text-muted">
          {income ? (
            copy.transactions.income
          ) : t.category ? (
            <>
              {t.category.name}
              <CategoryTypeBadge type={t.category.type} />
            </>
          ) : t.source === "CSV" ? (
            <Badge tone="warning">{copy.transactions.uncategorized}</Badge>
          ) : (
            copy.transactions.noCategory
          )}
          {t.source === "CSV" && <Badge tone="neutral">{copy.transactions.csvBadge}</Badge>}
        </span>
      </span>

      <span className={cn("shrink-0 font-semibold whitespace-nowrap", income ? "text-success" : "text-alert")}>
        {signedAmount(t)}
      </span>
    </Link>
  );
}
