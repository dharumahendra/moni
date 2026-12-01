import { Suspense } from "react";
import type { Metadata } from "next";
import { EditTransaction, TransactionFormSkeleton } from "@/components/transactions/EditTransaction";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Ubah transaksi · MONI" };

// `useParams` di EditTransaction baru tersedia saat request (id tidak diketahui saat build), jadi perlu Suspense.
export default function EditTransactionPage() {
  return (
    <Suspense fallback={<TransactionFormSkeleton />}>
      <EditTransaction />
    </Suspense>
  );
}
