"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IconCheck } from "@tabler/icons-react";
import { FormError } from "@/components/auth/FormError";
import { Button, Input, Select, buttonClass } from "@/components/ui";
import { useLatestRates } from "@/hooks/useExchangeRates";
import { toApiError } from "@/lib/api";
import { amountInputToApi, API_AMOUNT_PATTERN, formatAmountInput } from "@/lib/amount";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { addDays, formatIDR, todayWIB } from "@/lib/format";
import { applyApiError } from "@/lib/formErrors";
import { estimateIdr } from "@/lib/rates";
import { goalFormFields, goalFormSchema, type GoalFormInput, type GoalFormOutput } from "@/lib/validation/goal";
import { SUPPORTED_CURRENCIES } from "@/types/api";
import { GoalTicket } from "./GoalTicket";

/** Field per langkah: 1) tujuan + mata uang, 2) tanggal, 3) nominal. */
const STEPS = [["destinationCountry", "targetCurrency"], ["targetDate"], ["targetAmount"]] as const;
const LAST = STEPS.length - 1;

function stepOf(field: string): number {
  return STEPS.findIndex((fields) => (fields as readonly string[]).includes(field));
}

type GoalWizardProps = {
  defaultValues?: GoalFormInput;
  submitLabel: string;
  /** Simpan ke API. Error yang dilempar ditampilkan di form/field terkait. */
  onSubmit: (values: GoalFormOutput) => Promise<unknown>;
  cancelHref: string;
  /** Dipanggil saat Batal ditekan (mis. untuk mereset form). */
  onCancel?: () => void;
  /** Mode ubah: semua langkah sudah terisi, jadi bisa lompat ke langkah mana saja. */
  allStepsReachable?: boolean;
};

const EMPTY: GoalFormInput = { destinationCountry: "", targetCurrency: "" as GoalFormInput["targetCurrency"], targetDate: "", targetAmount: "" };

/** Form target berbentuk tiket + wizard 3 langkah (keputusan desain alternatif B). */
export function GoalWizard({
  defaultValues = EMPTY,
  submitLabel,
  onSubmit,
  cancelHref,
  onCancel,
  allStepsReachable = false,
}: GoalWizardProps) {
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(allStepsReachable ? LAST : 0);
  const [direction, setDirection] = useState<"next" | "back">("next");
  const [formError, setFormError] = useState<string>();
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const {
    register,
    control,
    trigger,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<GoalFormInput, unknown, GoalFormOutput>({
    resolver: zodResolver(goalFormSchema),
    defaultValues,
  });

  const [country, currency, date, amountInput] = useWatch({ control, name: [...goalFormFields] });
  const rates = useLatestRates();
  const apiAmount = amountInputToApi(amountInput ?? "");
  const validAmount = API_AMOUNT_PATTERN.test(apiAmount) && Number(apiAmount) > 0 ? apiAmount : "";
  const idr = currency ? estimateIdr(validAmount, rates.data?.get(currency)) : null;

  // Setelah pindah langkah, fokus ke judul pertanyaan supaya pembaca layar ikut membacakan.
  useEffect(() => {
    if (moved.current) stepHeading.current?.focus();
  }, [step]);

  function goTo(target: number) {
    moved.current = true;
    setDirection(target > step ? "next" : "back");
    setStep(target);
    setReached((r) => Math.max(r, target));
  }

  async function next() {
    if (await trigger([...STEPS[step]])) goTo(step + 1);
  }

  async function saveValid(values: GoalFormOutput) {
    setFormError(undefined);
    try {
      await onSubmit(values);
    } catch (error) {
      setFormError(applyApiError(error, setError, goalFormFields));
      // Error dari server untuk field di langkah lain → tampilkan langkah itu.
      const serverFields = toApiError(error).fieldErrors.map((detail) => detail.field);
      const first = goalFormFields.find((field) => serverFields.includes(field));
      if (first && stepOf(first) !== step) goTo(stepOf(first));
    }
  }

  // Validasi gagal saat simpan (mis. tanggal sudah lewat di mode ubah) → buka langkah field pertama yang salah.
  function saveInvalid(invalid: Partial<Record<string, unknown>>) {
    const first = goalFormFields.find((field) => invalid[field]);
    if (first && stepOf(first) !== step) goTo(stepOf(first));
  }

  function onFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < LAST) void next();
    else void handleSubmit(saveValid, saveInvalid)(event);
  }

  return (
    <div className="grid max-w-4xl overflow-hidden rounded-xl border border-line bg-surface md:min-h-100 md:grid-cols-[280px_minmax(0,1fr)]">
      <GoalTicket country={country?.trim() ?? ""} currency={currency ?? ""} date={date ?? ""} amount={validAmount} estimateIdr={idr} />

      <form
        noValidate
        onSubmit={onFormSubmit}
        className="flex min-w-0 flex-col p-5 md:p-7"
      >
        <Stepper step={step} reached={reached} onGoTo={goTo} />

        <div key={step} className={cn("flex flex-1 flex-col motion-safe:animate-step-next", direction === "back" && "motion-safe:animate-step-back")}>
          <h2 ref={stepHeading} tabIndex={-1} className="mt-4 mb-4 text-[19px] leading-snug font-extrabold outline-none md:text-[22px]">
            {copy.goalForm.questions[step]}
          </h2>

          <div className="flex flex-col gap-4">
            {step === 0 && (
              <>
                <Input
                  label={copy.goalForm.country}
                  placeholder={copy.goalForm.countryPlaceholder}
                  autoComplete="country-name"
                  maxLength={100}
                  error={errors.destinationCountry?.message}
                  {...register("destinationCountry")}
                />
                <Select
                  label={copy.goalForm.currency}
                  hint={copy.goalForm.currencyHint}
                  error={errors.targetCurrency?.message}
                  {...register("targetCurrency")}
                >
                  <option value="" disabled>
                    {copy.goalForm.currencyPlaceholder}
                  </option>
                  {SUPPORTED_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code} — {copy.currencyNames[code]}
                    </option>
                  ))}
                </Select>
              </>
            )}

            {step === 1 && (
              <Input
                type="date"
                label={copy.goalForm.date}
                hint={copy.goalForm.dateHint}
                min={addDays(todayWIB(), 1)}
                error={errors.targetDate?.message}
                {...register("targetDate")}
              />
            )}

            {step === 2 && (
              <Controller
                control={control}
                name="targetAmount"
                render={({ field }) => (
                  <Input
                    label={copy.goalForm.amount}
                    prefix={currency}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    hint={idr !== null ? copy.goalForm.estimate(formatIDR(idr)) : copy.goalForm.amountHint(currency ?? "")}
                    error={errors.targetAmount?.message}
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(event) => field.onChange(formatAmountInput(event.target.value))}
                  />
                )}
              />
            )}
          </div>
        </div>

        <FormError message={formError} />

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {step === 0 ? (
            <Link href={cancelHref} onClick={onCancel} className={buttonClass({ variant: "secondary" })}>
              {copy.goalForm.cancel}
            </Link>
          ) : (
            <Button variant="secondary" onClick={() => goTo(step - 1)} disabled={isSubmitting}>
              {copy.goalForm.back}
            </Button>
          )}
          <Button type="submit" loading={isSubmitting} loadingLabel={copy.goalForm.saving}>
            {step < LAST ? copy.goalForm.next : submitLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Titik bernomor + garis progres. Langkah yang sudah dilewati bisa diklik untuk kembali. */
function Stepper({ step, reached, onGoTo }: { step: number; reached: number; onGoTo: (step: number) => void }) {
  return (
    <div>
      <ol aria-label={copy.goalForm.stepsLabel} className="flex items-center gap-2">
        {STEPS.map((_, index) => {
          const done = index < step;
          const current = index === step;
          const active = index <= step;
          const clickable = !current && index <= reached;
          const dot = (
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-caption font-bold transition-colors",
                active ? "bg-primary text-white" : "bg-neutral-bg text-muted",
              )}
            >
              {done ? <IconCheck size={14} stroke={3} aria-hidden /> : index + 1}
            </span>
          );
          return (
            <li key={index} aria-current={current ? "step" : undefined} className="flex flex-1 items-center gap-2 last:flex-none">
              {clickable ? (
                <button
                  type="button"
                  onClick={() => onGoTo(index)}
                  aria-label={copy.goalForm.goToStep(index + 1)}
                  className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                >
                  {dot}
                </button>
              ) : (
                <span aria-label={copy.goalForm.stepOf(index + 1, STEPS.length)}>{dot}</span>
              )}
              {index < LAST && (
                <span aria-hidden className={cn("h-0.5 flex-1 rounded-full transition-colors", index < step ? "bg-primary" : "bg-line")} />
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-caption text-muted">{copy.goalForm.stepOf(step + 1, STEPS.length)}</p>
    </div>
  );
}
