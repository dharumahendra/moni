import { cn } from "@/lib/cn";

export type BadgeTone = "success" | "alert" | "warning" | "neutral";

const tones: Record<BadgeTone, string> = {
  success: "bg-success-bg text-success-fg",
  alert: "bg-alert-bg text-alert-fg",
  warning: "bg-warning-bg text-warning-fg",
  neutral: "bg-neutral-bg text-neutral-fg",
};

export type BadgeProps = React.ComponentProps<"span"> & { tone?: BadgeTone };

export function Badge({ tone = "neutral", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-[3px] text-badge font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
