"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormError } from "@/components/auth/FormError";
import { CategoryTypeBadge } from "@/components/moni/badges";
import { Banner, Button, Input, buttonClass } from "@/components/ui";
import { useCategories } from "@/hooks/useTransactions";
import { formatAmountInput } from "@/lib/amount";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { todayWIB } from "@/lib/format";
import { applyApiError } from "@/lib/formErrors";
import {
  transactionFormFields,
  transactionFormSchema,
  type TransactionFormInput,
  type TransactionFormOutput,
} from "@/lib/validation/transaction";
import type { TransactionType } from "@/types/api";
import { CategoryIcon } from "./categoryIcon";

type TransactionFormProps = {
  defaultValues: TransactionFormInput;
  submitLabel: string;
  onSubmit: (values: TransactionFormOutput) => Promise<unknown>;
  cancelHref: string;
  /** Dipanggil saat Batal ditekan (mis. untuk mereset form). */
  onCancel?: () => void;
  /** Transaksi dari CSV: jenis, nominal, dan tanggal tidak bisa diubah (409 CSV_TRANSACTION_LOCKED). */
  csvLocked?: boolean;
  /** Aksi tambahan di bawah form, mis. tombol hapus. */
  footer?: React.ReactNode;
};

const focusRing = "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-secondary";

/** Form transaksi alternatif B: slider jenis, nominal besar, grid kategori berikon. */
export function TransactionForm({
  defaultValues,
  submitLabel,
  onSubmit,
  cancelHref,
  onCancel,
  csvLocked = false,
  footer,
}: TransactionFormProps) {
  const [formError, setFormError] = useState<string>();
  const amountId = useId();
  const amountErrorId = useId();
  const categories = useCategories();

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormInput, unknown, TransactionFormOutput>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues,
  });

  const [type, categoryId] = useWatch({ control, name: ["type", "categoryId"] });
  const income = type === "INCOME";
  const selectedCategory = categories.data?.find((category) => category.id === categoryId);

  async function save(values: TransactionFormOutput) {
    setFormError(undefined);
    try {
      await onSubmit(values);
    } catch (error) {
      setFormError(applyApiError(error, setError, transactionFormFields, { UNKNOWN_CATEGORY: "categoryId" }));
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(save)(event)}
      className="flex max-w-xl flex-col gap-6 rounded-xl border border-line bg-surface p-5 md:p-6"
    >
      {csvLocked && <Banner tone="warning" title={copy.transactionForm.csvLocked} />}

      {/* Slider jenis: pill bergeser, merah = pengeluaran, hijau = pemasukan. */}
      <fieldset disabled={csvLocked}>
        <legend className="sr-only">{copy.transactionForm.typeLabel}</legend>
        <div className="relative grid grid-cols-2 rounded-full border border-line bg-page p-[3px]">
          <span
            aria-hidden
            className={cn(
              "absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] rounded-full transition-[translate,background-color] duration-300 motion-reduce:transition-none",
              income ? "translate-x-full bg-success" : "bg-alert",
              csvLocked && "opacity-60",
            )}
          />
          {(["EXPENSE", "INCOME"] as const satisfies TransactionType[]).map((value) => (
            <label
              key={value}
              className={cn(
                "relative flex h-10 items-center justify-center rounded-full font-bold transition-colors",
                type === value ? "text-white" : "text-muted",
                csvLocked ? "cursor-not-allowed" : "cursor-pointer",
                focusRing,
              )}
            >
              <input type="radio" value={value} className="sr-only" {...register("type")} />
              {value === "EXPENSE" ? copy.transactions.expense : copy.transactions.income}
            </label>
          ))}
        </div>
      </fieldset>

      {/* Nominal besar di tengah. */}
      <div className="flex flex-col items-center gap-1">
        <label htmlFor={amountId} className="text-caption text-muted">
          {copy.transactionForm.amount}
        </label>
        <Controller
          control={control}
          name="amount"
          render={({ field }) => (
            <div
              className={cn(
                "flex items-baseline gap-2 border-b-2 px-2 pb-1 text-[30px] leading-tight font-semibold transition-colors",
                errors.amount ? "border-alert" : "border-transparent focus-within:border-secondary",
                income ? "text-success" : "text-secondary",
              )}
            >
              <span aria-hidden>Rp</span>
              <input
                id={amountId}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                readOnly={csvLocked}
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={errors.amount ? amountErrorId : undefined}
                className="field-sizing-content min-w-[2ch] max-w-[12ch] bg-transparent text-center outline-none placeholder:text-disabled-fg read-only:cursor-not-allowed"
                name={field.name}
                ref={field.ref}
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(formatAmountInput(event.target.value))}
              />
            </div>
          )}
        />
        {errors.amount && (
          <p id={amountErrorId} className="text-caption text-alert">
            {errors.amount.message}
          </p>
        )}
      </div>

      {/* Kategori hanya untuk pengeluaran (backend tidak mengkategorikan pemasukan). */}
      {!income && (
        <fieldset>
          <legend className="mb-2 text-caption text-muted">{copy.transactionForm.categoryLabel}</legend>
          {categories.isError ? (
            <div className="flex items-center gap-3">
              <p role="alert" className="text-caption text-alert-fg">
                {copy.transactionForm.categoriesError}
              </p>
              <Button variant="secondary" size="sm" onClick={() => categories.refetch()}>
                {copy.retry}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-4">
              {categories.isPending
                ? Array.from({ length: 8 }, (_, i) => (
                    <div key={i} className="h-[68px] animate-pulse rounded-[10px] border border-line bg-page" />
                  ))
                : categories.data.map((category) => (
                    <label
                      key={category.id}
                      className={cn(
                        "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] border border-line bg-surface px-1 py-2 text-center text-[11px] leading-tight transition-colors hover:bg-page",
                        category.type === "ESSENTIAL"
                          ? "has-checked:border-success has-checked:bg-success-bg"
                          : "has-checked:border-stable has-checked:bg-neutral-bg",
                        focusRing,
                      )}
                    >
                      <input type="radio" value={category.id} className="sr-only" {...register("categoryId")} />
                      <CategoryIcon name={category.name} size={20} stroke={1.75} aria-hidden />
                      {category.name}
                    </label>
                  ))}
              {!categories.isPending && (
                <label
                  className={cn(
                    "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] border border-dashed border-line px-1 py-2 text-center text-[11px] leading-tight text-muted transition-colors hover:bg-page has-checked:border-ink has-checked:text-ink",
                    focusRing,
                  )}
                >
                  <input type="radio" value="" className="sr-only" {...register("categoryId")} />
                  <CategoryIcon name={null} size={20} stroke={1.75} aria-hidden />
                  {copy.transactionForm.noCategory}
                </label>
              )}
            </div>
          )}
          <div className="mt-2 min-h-5" aria-live="polite">
            {selectedCategory && <CategoryTypeBadge type={selectedCategory.type} />}
          </div>
          {errors.categoryId && <p className="text-caption text-alert">{errors.categoryId.message}</p>}
        </fieldset>
      )}

      <Input
        label={copy.transactionForm.description}
        placeholder={copy.transactionForm.descriptionPlaceholder}
        maxLength={255}
        error={errors.description?.message}
        {...register("description")}
      />

      <Input
        type="date"
        label={copy.transactionForm.date}
        max={todayWIB()}
        readOnly={csvLocked}
        error={errors.date?.message}
        {...register("date")}
      />

      <FormError message={formError} />

      <div className="flex flex-col gap-2">
        <Button type="submit" fullWidth loading={isSubmitting} loadingLabel={copy.transactionForm.saving}>
          {submitLabel}
        </Button>
        <Link href={cancelHref} onClick={onCancel} className={buttonClass({ variant: "ghost", fullWidth: true })}>
          {copy.transactionForm.cancel}
        </Link>
      </div>

      {footer}
    </form>
  );
}
