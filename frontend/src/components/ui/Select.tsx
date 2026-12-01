"use client";

import { useId } from "react";
import { IconChevronDown } from "@tabler/icons-react";
import { cn } from "@/lib/cn";
import { Field, controlClass, describedBy } from "./Field";

export type SelectProps = React.ComponentProps<"select"> & {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
};

export function Select({ label, hint, error, id, className, children, ...props }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <Field id={selectId} label={label} hint={hint} error={error}>
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(selectId, error, hint)}
          className={cn(controlClass(error), "appearance-none pr-9", className)}
          {...props}
        >
          {children}
        </select>
        <IconChevronDown
          size={16}
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
        />
      </div>
    </Field>
  );
}
