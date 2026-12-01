"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { Field, controlClass, describedBy } from "./Field";

export type InputProps = Omit<React.ComponentProps<"input">, "prefix"> & {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  /** Blok di kiri input, mis. "Rp" atau kode mata uang tujuan. */
  prefix?: React.ReactNode;
};

export function Input({ label, hint, error, prefix, id, className, ...props }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const input = (
    <input
      id={inputId}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(inputId, error, hint)}
      className={cn(controlClass(error), prefix && "rounded-l-none", className)}
      {...props}
    />
  );

  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      {prefix ? (
        <div className="flex">
          <span
            className={cn(
              "flex items-center rounded-l-lg border border-r-0 bg-page px-3 text-caption font-semibold whitespace-nowrap text-muted",
              error ? "border-alert" : "border-line",
            )}
          >
            {prefix}
          </span>
          {input}
        </div>
      ) : (
        input
      )}
    </Field>
  );
}
