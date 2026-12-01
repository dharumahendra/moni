import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { copy } from "@/lib/copy";
import { formatNumber } from "@/lib/format";
import type { CategoryType, SavingStatus } from "@/types/api";

const statusTone: Record<SavingStatus, BadgeTone> = {
  ON_TRACK: "success",
  AT_RISK: "warning",
  DEFICIT: "alert",
};

export function StatusBadge({ status }: { status: SavingStatus }) {
  return <Badge tone={statusTone[status]}>{copy.status[status]}</Badge>;
}

export function CategoryTypeBadge({ type }: { type: CategoryType }) {
  return <Badge tone={type === "ESSENTIAL" ? "success" : "neutral"}>{copy.categoryType[type]}</Badge>;
}

/** Ambang yang sama dengan backend: rupiah melemah > 1% memicu AT_RISK. */
export const RATE_CHANGE_THRESHOLD = 1;

export type RateTrend = "weakening" | "strengthening" | "stable";

/** `changePercent` positif = rupiah diprediksi melemah terhadap mata uang tujuan. */
export function rateTrend(changePercent: number): RateTrend {
  if (changePercent > RATE_CHANGE_THRESHOLD) return "weakening";
  if (changePercent < -RATE_CHANGE_THRESHOLD) return "strengthening";
  return "stable";
}

const trendTone: Record<RateTrend, BadgeTone> = {
  weakening: "alert",
  strengthening: "success",
  stable: "neutral",
};

export function RateChangeBadge({ changePercent }: { changePercent: number }) {
  const trend = rateTrend(changePercent);
  const arrow = trend === "weakening" ? "▲" : trend === "strengthening" ? "▼" : "";
  const pct = `${formatNumber(Math.abs(changePercent).toFixed(1))}%`;
  return (
    <Badge tone={trendTone[trend]}>
      {arrow && <span aria-hidden>{arrow}</span>}
      {copy.rate[trend]} {pct}
    </Badge>
  );
}
