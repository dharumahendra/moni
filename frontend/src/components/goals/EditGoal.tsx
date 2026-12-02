"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Button, Card, buttonClass } from "@/components/ui";
import { useFormReset } from "@/hooks/useFormReset";
import { useGoal, useUpdateGoal } from "@/hooks/useGoals";
import { toApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { GoalWizard, wizardFrame } from "./GoalWizard";
import { toFormValues, toUpdateInput } from "./goalInput";

/** Kerangka abu-abu selama data goal dimuat. */
export function GoalWizardSkeleton() {
  return (
    <div role="status" className={cn(wizardFrame, "animate-pulse")}>
      <span className="sr-only">{copy.goals.loading}</span>
      <div className="h-40 rounded-2xl bg-linear-to-b from-ticket-from/80 to-ticket-to/80 md:h-auto md:rounded-none" />
      <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 md:rounded-none md:border-0 md:p-8">
        <div className="h-7 w-2/3 rounded-full bg-neutral-bg" />
        <div className="h-6 w-1/2 rounded bg-neutral-bg" />
        <div className="h-10 rounded-lg bg-neutral-bg" />
        <div className="h-10 rounded-lg bg-neutral-bg" />
      </div>
    </div>
  );
}

function Notice({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <Card className="flex max-w-xl flex-col items-start gap-3">
      <p role="alert">{message}</p>
      <div className="flex flex-wrap gap-2">
        {children}
        <Link href="/goals" className={buttonClass({ variant: "secondary", size: "sm" })}>
          {copy.goalForm.backToList}
        </Link>
      </div>
    </Card>
  );
}

/** Ubah target memakai wizard yang sama dengan buat target; hanya field yang berubah yang dikirim. */
export function EditGoal() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const goal = useGoal(id);
  const updateGoal = useUpdateGoal(id);
  const form = useFormReset();

  if (goal.isPending) return <GoalWizardSkeleton />;

  if (goal.isError) {
    const error = toApiError(goal.error);
    if (error.status === 404) return <Notice message={copy.goalForm.notFound} />;
    return (
      <Notice message={`${copy.goals.loadError} ${error.message}`}>
        <Button variant="secondary" size="sm" onClick={() => goal.refetch()}>
          {copy.retry}
        </Button>
      </Notice>
    );
  }

  if (goal.data.status === "CANCELLED") return <Notice message={copy.goalForm.cancelledLocked} />;

  const current = goal.data;
  return (
    <GoalWizard
      key={`${current.id}-${form.key}`}
      allStepsReachable
      defaultValues={toFormValues(current)}
      submitLabel={copy.goalForm.editSubmit}
      cancelHref="/goals"
      onCancel={form.reset}
      onSubmit={async (values) => {
        const changes = toUpdateInput(values, current);
        if (Object.keys(changes).length > 0) await updateGoal.mutateAsync(changes);
        form.reset();
        router.push("/goals");
      }}
    />
  );
}
