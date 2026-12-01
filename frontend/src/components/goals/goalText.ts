import { copy } from "@/lib/copy";
import type { Goal } from "@/types/api";

/** Nama goal untuk judul: negara tujuan, atau "Target AUD" kalau negara kosong. */
export function goalTitle(goal: Pick<Goal, "destinationCountry" | "targetCurrency">): string {
  return goal.destinationCountry?.trim() || copy.goals.untitled(goal.targetCurrency);
}
