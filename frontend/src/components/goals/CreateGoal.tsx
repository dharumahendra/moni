"use client";

import { useRouter } from "next/navigation";
import { useFormReset } from "@/hooks/useFormReset";
import { useCreateGoal } from "@/hooks/useGoals";
import { copy } from "@/lib/copy";
import { GoalWizard } from "./GoalWizard";
import { toCreateInput } from "./goalInput";

export function CreateGoal() {
  const router = useRouter();
  const createGoal = useCreateGoal();
  const form = useFormReset();

  return (
    <GoalWizard
      key={form.key}
      submitLabel={copy.goalForm.createSubmit}
      cancelHref="/goals"
      onCancel={form.reset}
      onSubmit={async (values) => {
        await createGoal.mutateAsync(toCreateInput(values));
        form.reset();
        router.push("/goals");
      }}
    />
  );
}
