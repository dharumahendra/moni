import type { Metadata } from "next";
import { AlertsView } from "@/components/alerts/AlertsView";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Peringatan · MONI" };

export default function Page() {
  return <AlertsView />;
}
