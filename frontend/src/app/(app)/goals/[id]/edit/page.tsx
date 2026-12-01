import { Suspense } from "react";
import type { Metadata } from "next";
import { EditGoal, GoalWizardSkeleton } from "@/components/goals/EditGoal";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Ubah target · MONI" };

// `useParams` di EditGoal baru tersedia saat request (id tidak diketahui saat build), jadi perlu Suspense.
export default function EditGoalPage() {
  return (
    <Suspense fallback={<GoalWizardSkeleton />}>
      <EditGoal />
    </Suspense>
  );
}
