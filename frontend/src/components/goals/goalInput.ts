import { apiToAmountInput } from "@/lib/amount";
import type { GoalFormInput, GoalFormOutput } from "@/lib/validation/goal";
import type { Goal, GoalInput } from "@/types/api";

/** Nilai form → body POST. Negara kosong tidak dikirim (backend menolak string kosong). */
export function toCreateInput(values: GoalFormOutput): GoalInput {
  const { destinationCountry, ...rest } = values;
  return destinationCountry ? { destinationCountry, ...rest } : rest;
}

/** "25000.50" dan "25000.5" dianggap sama. */
function sameAmount(a: string, b: string): boolean {
  const normalize = (v: string) => (v.includes(".") ? v.replace(/\.?0+$/, "") : v);
  return normalize(a) === normalize(b);
}

/** Nilai form → body PUT parsial: hanya field yang berubah. Negara dikosongkan → null. */
export function toUpdateInput(values: GoalFormOutput, goal: Goal): Partial<GoalInput> {
  const changes: Partial<GoalInput> = {};
  const country = values.destinationCountry || null;
  if (country !== goal.destinationCountry) changes.destinationCountry = country;
  if (values.targetCurrency !== goal.targetCurrency) changes.targetCurrency = values.targetCurrency;
  if (values.targetDate !== goal.targetDate) changes.targetDate = values.targetDate;
  if (!sameAmount(values.targetAmount, goal.targetAmount)) changes.targetAmount = values.targetAmount;
  return changes;
}

/** Goal dari API → nilai awal form ubah. */
export function toFormValues(goal: Goal): GoalFormInput {
  return {
    destinationCountry: goal.destinationCountry ?? "",
    targetCurrency: goal.targetCurrency,
    targetDate: goal.targetDate,
    targetAmount: apiToAmountInput(goal.targetAmount),
  };
}
