import type { Metadata } from "next";
import { GoalsView } from "@/components/goals/GoalsView";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Target · MONI" };

export default function GoalsPage() {
  return <GoalsView />;
}
