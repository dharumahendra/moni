import { IconAlertTriangle } from "@tabler/icons-react";
import { cn } from "@/lib/cn";

type Tone = "alert" | "warning";

const tones: Record<Tone, string> = {
  alert: "border-alert bg-alert-bg text-alert-fg",
  warning: "border-warning bg-warning-bg text-warning-fg",
};

const iconTones: Record<Tone, string> = { alert: "text-alert", warning: "text-warning" };

/** Banner Smart Alert: ikon peringatan, judul tebal, sub-teks, aksi di kanan. */
export function Banner({
  tone = "alert",
  title,
  description,
  action,
  className,
}: {
  tone?: Tone;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn("flex flex-wrap items-start gap-3 rounded-xl border px-4 py-3", tones[tone], className)}
    >
      <IconAlertTriangle size={20} aria-hidden className={cn("mt-0.5 shrink-0", iconTones[tone])} />
      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        {description && <p className="text-body">{description}</p>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
