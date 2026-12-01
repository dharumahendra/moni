"use client";

import { useRouter } from "next/navigation";
import { useFormReset } from "@/hooks/useFormReset";
import { useCreateTransaction } from "@/hooks/useTransactions";
import { copy } from "@/lib/copy";
import { TransactionForm } from "./TransactionForm";
import { emptyTransactionForm, toCreateTransaction } from "./transactionInput";

export function CreateTransaction() {
  const router = useRouter();
  const createTransaction = useCreateTransaction();
  const form = useFormReset();

  return (
    <TransactionForm
      key={form.key}
      // Tanggal default = hari ini (WIB); dihitung ulang setiap form dipasang ulang.
      defaultValues={emptyTransactionForm()}
      submitLabel={copy.transactionForm.createSubmit}
      cancelHref="/transactions"
      onCancel={form.reset}
      onSubmit={async (values) => {
        await createTransaction.mutateAsync(toCreateTransaction(values));
        form.reset();
        router.push("/transactions");
      }}
    />
  );
}
