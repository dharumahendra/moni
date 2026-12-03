"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { IconTrash } from "@tabler/icons-react";
import { Button, Card, ConfirmDialog, buttonClass } from "@/components/ui";
import { useFormReset } from "@/hooks/useFormReset";
import { useDeleteTransaction, useTransaction, useUpdateTransaction } from "@/hooks/useTransactions";
import { toApiError } from "@/lib/api";
import { copy } from "@/lib/copy";
import { TransactionForm } from "./TransactionForm";
import { signedAmount, transactionTitle } from "./TransactionRow";
import { toTransactionForm, toUpdateTransaction } from "./transactionInput";

/** Kerangka abu-abu selama transaksi dimuat. */
export function TransactionFormSkeleton() {
  return (
    <div role="status" className="flex max-w-xl animate-pulse flex-col gap-6 rounded-xl border border-line bg-surface p-6">
      <span className="sr-only">{copy.transactionForm.loading}</span>
      <div className="h-11 rounded-full bg-neutral-bg" />
      <div className="mx-auto h-10 w-48 rounded-lg bg-neutral-bg" />
      <div className="h-40 rounded-lg bg-neutral-bg" />
      <div className="h-10 rounded-lg bg-neutral-bg" />
    </div>
  );
}

function Notice({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <Card className="flex max-w-xl flex-col items-start gap-3">
      <p role="alert">{message}</p>
      <div className="flex flex-wrap gap-2">
        {children}
        <Link href="/transactions" className={buttonClass({ variant: "secondary", size: "sm" })}>
          {copy.transactionForm.backToList}
        </Link>
      </div>
    </Card>
  );
}

/** Ubah atau hapus transaksi. Transaksi CSV hanya bisa diubah kategori & deskripsinya. */
export function EditTransaction() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const deleteTransaction = useDeleteTransaction();
  // Halaman tetap ter-mount (Activity) setelah pindah; jangan ambil lagi transaksi yang baru dihapus (404).
  const deleted = deleteTransaction.isSuccess && deleteTransaction.variables === id;
  const transaction = useTransaction(id, { enabled: !deleted });
  const updateTransaction = useUpdateTransaction(id);
  const form = useFormReset();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (transaction.isPending) return <TransactionFormSkeleton />;

  if (transaction.isError) {
    const error = toApiError(transaction.error);
    if (error.status === 404) return <Notice message={copy.transactionForm.notFound} />;
    return (
      <Notice message={`${copy.transactions.loadError} ${error.message}`}>
        <Button variant="secondary" size="sm" onClick={() => transaction.refetch()}>
          {copy.retry}
        </Button>
      </Notice>
    );
  }

  const current = transaction.data;

  async function remove() {
    try {
      await deleteTransaction.mutateAsync(current.id);
      setConfirmDelete(false);
      router.push("/transactions");
    } catch {
      // Pesan error tampil di dialog.
    }
  }

  return (
    <>
      <TransactionForm
        key={`${current.id}-${form.key}`}
        defaultValues={toTransactionForm(current)}
        csvLocked={current.source === "CSV"}
        submitLabel={copy.transactionForm.editSubmit}
        cancelHref="/transactions"
        onCancel={form.reset}
        onSubmit={async (values) => {
          const changes = toUpdateTransaction(values, current);
          if (Object.keys(changes).length > 0) await updateTransaction.mutateAsync(changes);
          form.reset();
          router.push("/transactions");
        }}
        footer={
          <div className="border-t border-line pt-4">
            <Button variant="dangerGhost" fullWidth onClick={() => setConfirmDelete(true)}>
              <IconTrash size={18} aria-hidden />
              {copy.transactionForm.delete}
            </Button>
          </div>
        }
      />
      <ConfirmDialog
        open={confirmDelete}
        title={copy.transactionForm.deleteTitle}
        description={copy.transactionForm.deleteDescription(transactionTitle(current), signedAmount(current))}
        confirmLabel={copy.transactionForm.deleteConfirm}
        cancelLabel={copy.transactionForm.deleteBack}
        loading={deleteTransaction.isPending}
        loadingLabel={copy.transactionForm.deleting}
        error={deleteTransaction.error ? toApiError(deleteTransaction.error).message : null}
        tone="danger"
        onConfirm={remove}
        onCancel={() => {
          setConfirmDelete(false);
          deleteTransaction.reset();
        }}
      />
    </>
  );
}
