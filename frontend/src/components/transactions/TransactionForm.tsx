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
import { formatDate, todayWIB } from "@/lib/format";
import { applyApiError } from "@/lib/formErrors";
import {
  transactionFormFields,
  transactionFormSchema,
  type TransactionFormInput,
  type TransactionFormOutput,
} from "@/lib/validation/transaction";
import type { Category, TransactionType } from "@/types/api";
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

const focusRing = "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary";

const tile =
  "flex h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-1 text-center text-[11px] leading-tight font-semibold text-ink transition-colors hover:bg-page has-checked:border-primary has-checked:bg-primary-bg has-checked:font-bold has-checked:text-primary-deep";

const fieldClass = "h-[46px] rounded-xl";

/** Kartu tiket di kanan form (desktop): pratinjau transaksi yang sedang diisi. */
function ReceiptPreview({
  type,
  amount,
  description,
  category,
  date,
}: {
  type: TransactionType;
  amount: string;
  description: string;
  category: Category | undefined;
  date: string;
}) {
  const t = copy.transactionForm.preview;
  const income = type === "INCOME";
  const rows = [
    { key: t.category, value: income ? copy.transactions.income : (category?.name ?? copy.transactionForm.noCategory) },
    { key: t.kind, value: income ? copy.transactions.income : category ? copy.categoryType[category.type] : "–" },
    { key: t.date, value: date ? formatDate(date) : "–" },
  ];
  return (
    <aside
      aria-label={t.label}
      className="sticky top-24 hidden w-80 shrink-0 flex-col overflow-hidden rounded-2xl bg-linear-to-b from-ticket-from to-ticket-to text-white lg:flex"
    >
      <div className="flex flex-col gap-1.5 p-6">
        <p className="text-[11px] font-bold tracking-widest text-primary-soft uppercase">{t.label}</p>
        <p aria-live="polite" className="text-[30px] leading-tight font-extrabold break-all">
          {income ? "+" : "−"}Rp {amount || "0"}
        </p>
        <p className="truncate text-body font-medium text-primary-soft">{description.trim() || t.untitled}</p>
      </div>
      <div aria-hidden className="relative h-4">
        <span className="absolute inset-x-6 top-1/2 border-t-2 border-dashed border-white/35" />
        <span className="absolute top-0 -left-2 size-4 rounded-full bg-page" />
        <span className="absolute top-0 -right-2 size-4 rounded-full bg-page" />
      </div>
      <dl className="flex flex-col gap-3 p-6">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center gap-3">
            <dt className="flex-1 text-caption font-medium text-primary-soft">{row.key}</dt>
            <dd className="text-[13px] font-bold">{row.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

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

  const [type, categoryId, amount, description, date] = useWatch({
    control,
    name: ["type", "categoryId", "amount", "description", "date"],
  });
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
    <div className="flex items-start gap-6">
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(save)(event)}
        className="flex w-full max-w-[640px] flex-col gap-5 rounded-2xl border border-line bg-surface p-5 md:gap-6 md:p-7"
      >
        {csvLocked && <Banner tone="warning" title={copy.transactionForm.csvLocked} />}

        {/* Slider jenis: pill bergeser, merah = pengeluaran, hijau = pemasukan. */}
        <fieldset disabled={csvLocked}>
          <legend className="sr-only">{copy.transactionForm.typeLabel}</legend>
          <div className="relative grid grid-cols-2 rounded-full border border-line bg-page p-1">
            <span
              aria-hidden
              className={cn(
                "absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full transition-[translate,background-color] duration-300 motion-reduce:transition-none",
                income ? "translate-x-full bg-success" : "bg-alert",
                csvLocked && "opacity-60",
              )}
            />
            {(["EXPENSE", "INCOME"] as const satisfies TransactionType[]).map((value) => (
              <label
                key={value}
                className={cn(
                  "relative flex h-[42px] items-center justify-center rounded-full font-bold transition-colors",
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
        <div className="flex flex-col items-center gap-1.5">
          <label htmlFor={amountId} className="text-caption font-semibold text-muted">
            {copy.transactionForm.amount}
          </label>
          <Controller
            control={control}
            name="amount"
            render={({ field }) => (
              <div
                className={cn(
                  "flex items-baseline gap-2 border-b-2 px-2 pb-1.5 text-[26px] leading-tight font-semibold transition-colors md:text-[30px]",
                  errors.amount ? "border-alert" : "border-transparent focus-within:border-primary",
                  income ? "text-success" : "text-primary",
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
                  className="field-sizing-content min-w-[2ch] max-w-[12ch] bg-transparent text-center text-[34px] font-extrabold outline-none md:text-[40px] placeholder:text-disabled-fg read-only:cursor-not-allowed"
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
            <legend className="mb-2.5 text-caption font-semibold text-muted">{copy.transactionForm.categoryLabel}</legend>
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
              <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-4 md:gap-2.5">
                {categories.isPending
                  ? Array.from({ length: 8 }, (_, i) => (
                      <div key={i} className="h-[76px] animate-pulse rounded-xl border border-line bg-page" />
                    ))
                  : categories.data.map((category) => (
                      <label key={category.id} className={cn(tile, focusRing)}>
                        <input type="radio" value={category.id} className="sr-only" {...register("categoryId")} />
                        <CategoryIcon name={category.name} size={22} stroke={1.75} aria-hidden />
                        {category.name}
                      </label>
                    ))}
                {!categories.isPending && (
                  <label className={cn(tile, focusRing)}>
                    <input type="radio" value="" className="sr-only" {...register("categoryId")} />
                    <CategoryIcon name={null} size={22} stroke={1.75} aria-hidden />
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

        <div className="grid gap-4 md:grid-cols-2">
          <Input
            label={copy.transactionForm.description}
            className={fieldClass}
            placeholder={copy.transactionForm.descriptionPlaceholder}
            maxLength={255}
            error={errors.description?.message}
            {...register("description")}
          />
          <Input
            type="date"
            label={copy.transactionForm.date}
            className={fieldClass}
            max={todayWIB()}
            readOnly={csvLocked}
            error={errors.date?.message}
            {...register("date")}
          />
        </div>

        <FormError message={formError} />

        <div className="flex flex-col gap-2">
          <Button
            type="submit"
            fullWidth
            loading={isSubmitting}
            loadingLabel={copy.transactionForm.saving}
            className="h-[46px] rounded-xl font-bold"
          >
            {submitLabel}
          </Button>
          <Link href={cancelHref} onClick={onCancel} className={buttonClass({ variant: "ghost", fullWidth: true, className: "h-[42px] rounded-xl font-bold" })}>
            {copy.transactionForm.cancel}
          </Link>
        </div>

        {footer}
      </form>
      <ReceiptPreview
        type={type}
        amount={amount}
        description={description ?? ""}
        category={income ? undefined : selectedCategory}
        date={date}
      />
    </div>
  );
}
