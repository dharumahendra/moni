import { cn } from "@/lib/cn";

/** Label + pesan bantuan/error yang dipakai bersama Input dan Select. */
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {label && (
        <label htmlFor={id} className={cn("text-caption", error ? "text-alert" : "text-muted")}>
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-caption text-alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-caption text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function describedBy(id: string, error?: React.ReactNode, hint?: React.ReactNode) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

export const controlClass = (error?: React.ReactNode) =>
  cn(
    "h-10 w-full rounded-lg border bg-surface px-3 text-[16px] text-ink sm:text-body",
    "placeholder:text-muted focus:outline-2 focus:-outline-offset-1",
    "disabled:cursor-not-allowed disabled:bg-page disabled:text-muted",
    error ? "border-alert focus:outline-alert" : "border-line focus:outline-secondary",
  );
