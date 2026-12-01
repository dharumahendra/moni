import { cn } from "@/lib/cn";

export function ProgressBar({
  value,
  label,
  className,
}: {
  /** 0–100; nilai di luar rentang dipotong. */
  value: number;
  /** Nama aksesibel, mis. "Progres tabungan". */
  label: string;
  className?: string;
}) {
  const pct = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn("h-2.5 w-full overflow-hidden rounded-full bg-page ring-1 ring-line ring-inset", className)}
    >
      <div className="h-full rounded-full bg-secondary transition-[width]" style={{ width: `${pct}%` }} />
    </div>
  );
}
