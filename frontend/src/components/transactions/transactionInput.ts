import { apiToAmountInput } from "@/lib/amount";
import { todayWIB } from "@/lib/format";
import type { TransactionFormInput, TransactionFormOutput } from "@/lib/validation/transaction";
import type { Transaction, TransactionInput } from "@/types/api";

/** Kategori hanya untuk pengeluaran; pemasukan selalu tanpa kategori. */
function categoryOf(values: TransactionFormOutput): string | null {
  return values.type === "EXPENSE" && values.categoryId ? values.categoryId : null;
}

export function emptyTransactionForm(): TransactionFormInput {
  return { type: "EXPENSE", amount: "", categoryId: "", description: "", date: todayWIB() };
}

export function toTransactionForm(t: Transaction): TransactionFormInput {
  return {
    type: t.type,
    amount: apiToAmountInput(t.amount),
    categoryId: t.categoryId ?? "",
    description: t.description ?? "",
    date: t.date,
  };
}

/** Nilai form → body POST. Field opsional yang kosong tidak dikirim. */
export function toCreateTransaction(values: TransactionFormOutput): TransactionInput {
  const categoryId = categoryOf(values);
  return {
    type: values.type,
    amount: values.amount,
    date: values.date,
    ...(categoryId && { categoryId }),
    ...(values.description && { description: values.description }),
  };
}

function sameAmount(a: string, b: string): boolean {
  const normalize = (v: string) => (v.includes(".") ? v.replace(/\.?0+$/, "") : v);
  return normalize(a) === normalize(b);
}

/** Nilai form → body PUT parsial (hanya yang berubah). Kosong → null. */
export function toUpdateTransaction(values: TransactionFormOutput, t: Transaction): Partial<TransactionInput> {
  const changes: Partial<TransactionInput> = {};
  if (values.type !== t.type) changes.type = values.type;
  if (!sameAmount(values.amount, t.amount)) changes.amount = values.amount;
  if (values.date !== t.date) changes.date = values.date;
  const categoryId = categoryOf(values);
  if (categoryId !== t.categoryId) changes.categoryId = categoryId;
  const description = values.description || null;
  if (description !== t.description) changes.description = description;
  return changes;
}
