import { cn } from "@/lib/cn";

type Accent = "primary" | "peach" | "alert" | "warning" | "success" | "stable";

const accents: Record<Accent, string> = {
  primary: "border-l-primary",
  peach: "border-l-peach",
  alert: "border-l-alert",
  warning: "border-l-warning",
  success: "border-l-success",
  stable: "border-l-stable",
};

export type CardProps = React.ComponentProps<"div"> & {
  /** Garis tebal di kiri dengan warna status; sudut kiri tidak dibulatkan. */
  accent?: Accent;
};

export function Card({ accent, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "border border-line bg-surface p-5",
        accent ? cn("rounded-r-2xl border-l-4", accents[accent]) : "rounded-2xl",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 className={cn("text-h3 text-ink", className)} {...props} />;
}
