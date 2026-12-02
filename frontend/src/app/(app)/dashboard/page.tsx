import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/DashboardView";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Dashboard · MONI" };

export default function DashboardPage() {
  return <DashboardView />;
}
