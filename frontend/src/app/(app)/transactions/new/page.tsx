import type { Metadata } from "next";
import { CreateTransaction } from "@/components/transactions/CreateTransaction";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Catat transaksi · MONI" };

export default function NewTransactionPage() {
  return <CreateTransaction />;
}
