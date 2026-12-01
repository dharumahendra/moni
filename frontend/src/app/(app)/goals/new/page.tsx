import type { Metadata } from "next";
import { CreateGoal } from "@/components/goals/CreateGoal";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Target baru · MONI" };

export default function NewGoalPage() {
  return <CreateGoal />;
}
