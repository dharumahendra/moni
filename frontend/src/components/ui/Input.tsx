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
  /** Elemen di dalam sisi kanan input, mis. tombol lihat password. */
  suffix?: React.ReactNode;
  /** Ikon dekoratif di dalam sisi kiri input. */
  leadingIcon?: React.ReactNode;
};

export function Input({ label, hint, error, prefix, suffix, leadingIcon, id, className, ...props }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const field = (
    <input
      id={inputId}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(inputId, error, hint)}
      className={cn(controlClass(error), prefix && "rounded-l-none", suffix && "pr-11", leadingIcon && "pl-10", className)}
      {...props}
    />
  );
  const input =
    suffix || leadingIcon ? (
      <div className="relative flex-1">
        {leadingIcon && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted">
            {leadingIcon}
          </span>
        )}
        {field}
        {suffix && <div className="absolute inset-y-0 right-0 flex items-center pr-1">{suffix}</div>}
      </div>
    ) : (
      field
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
