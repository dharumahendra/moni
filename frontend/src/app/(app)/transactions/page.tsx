import type { Metadata } from "next";
import { TransactionsView } from "@/components/transactions/TransactionsView";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Transaksi · MONI" };

export default function TransactionsPage() {
  return <TransactionsView />;
}
