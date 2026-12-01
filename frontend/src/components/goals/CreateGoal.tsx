"use client";

import { useRouter } from "next/navigation";
import { useCreateGoal } from "@/hooks/useGoals";
import { copy } from "@/lib/copy";
import { GoalWizard } from "./GoalWizard";
import { toCreateInput } from "./goalInput";

export function CreateGoal() {
  const router = useRouter();
  const createGoal = useCreateGoal();

  return (
    <GoalWizard
      submitLabel={copy.goalForm.createSubmit}
      cancelHref="/goals"
      onSubmit={async (values) => {
        await createGoal.mutateAsync(toCreateInput(values));
        router.push("/goals");
      }}
    />
  );
}
