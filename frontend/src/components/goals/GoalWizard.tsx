"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IconArrowRight, IconCheck } from "@tabler/icons-react";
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

/**
 * Pindah langkah lewat View Transitions: langkah lama keluar sementara yang baru masuk, dan tinggi kartu berubah halus
 * (gaya di globals.css, `.wizard-*`). Browser tanpa dukungan memakai animasi masuk biasa; "kurangi animasi" → langsung.
 */
function withStepTransition(direction: "next" | "back", update: () => void) {
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (typeof document.startViewTransition !== "function" || reduceMotion) {
    update();
    return;
  }
  document.documentElement.dataset.wizardDir = direction;
  document.startViewTransition(() => flushSync(update));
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

/** Desktop: satu kartu (tiket 340px + form). Mobile: tiket dan form jadi dua kartu bertumpuk. */
export const wizardFrame =
  "relative grid max-w-[1116px] gap-4 md:min-h-[500px] md:grid-cols-[340px_minmax(0,1fr)] md:gap-0 md:rounded-2xl md:border md:border-line md:bg-surface";

const fieldClass = "h-[46px] rounded-xl";
const ghostAction = "h-[42px] rounded-xl px-2 font-bold md:px-4";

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
    const nextDirection = target > step ? "next" : "back";
    withStepTransition(nextDirection, () => {
      setDirection(nextDirection);
      setStep(target);
      setReached((r) => Math.max(r, target));
    });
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
    <div className={wizardFrame}>
      <GoalTicket country={country?.trim() ?? ""} currency={currency ?? ""} date={date ?? ""} amount={validAmount} estimateIdr={idr} />
      {/* Lubang sobekan di sambungan tiket dan form (desktop). */}
      <span aria-hidden className="absolute -top-2 left-[332px] size-4 rounded-full bg-page max-md:hidden" />
      <span aria-hidden className="absolute -bottom-2 left-[332px] size-4 rounded-full bg-page max-md:hidden" />

      <form
        noValidate
        onSubmit={onFormSubmit}
        className="wizard-card flex min-w-0 flex-col gap-5 rounded-2xl border border-line bg-surface p-5 md:gap-7 md:rounded-none md:border-0 md:p-8"
      >
        <Stepper step={step} reached={reached} onGoTo={goTo} />

        <div key={step} className={cn("wizard-step flex flex-1 flex-col motion-safe:animate-step-next", direction === "back" && "motion-safe:animate-step-back")}>
          <h2 ref={stepHeading} tabIndex={-1} className="text-[18px] leading-snug font-extrabold outline-none md:text-[20px]">
            {copy.goalForm.questions[step]}
          </h2>
          <p className="mt-1 text-caption font-medium text-muted md:text-[13px]">{copy.goalForm.hints[step]}</p>

          <div className="mt-5 flex flex-col gap-4 md:mt-7">
            {step === 0 && (
              <>
                <Input
                  label={copy.goalForm.country}
                  placeholder={copy.goalForm.countryPlaceholder}
                  autoComplete="country-name"
                  maxLength={100}
                  className={fieldClass}
                  error={errors.destinationCountry?.message}
                  {...register("destinationCountry")}
                />
                <Select
                  label={copy.goalForm.currency}
                  hint={copy.goalForm.currencyHint}
                  className={fieldClass}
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
                className={fieldClass}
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
                    className={fieldClass}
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

        <div className="wizard-actions flex items-center justify-between gap-2">
          {step === 0 ? (
            <Link href={cancelHref} onClick={onCancel} className={buttonClass({ variant: "ghost", className: ghostAction })}>
              {copy.goalForm.cancel}
            </Link>
          ) : (
            <Button variant="ghost" className={ghostAction} onClick={() => goTo(step - 1)} disabled={isSubmitting}>
              {copy.goalForm.back}
            </Button>
          )}
          <Button type="submit" loading={isSubmitting} loadingLabel={copy.goalForm.saving} className="h-11 gap-2 rounded-xl px-[22px] font-bold">
            {step < LAST ? (
              <>
                {copy.goalForm.next}
                <IconArrowRight size={16} aria-hidden />
              </>
            ) : (
              submitLabel
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Lingkaran bernomor + nama langkah + garis. Langkah yang sudah dilewati bisa diklik untuk kembali. */
function Stepper({ step, reached, onGoTo }: { step: number; reached: number; onGoTo: (step: number) => void }) {
  return (
    <div className="wizard-stepper">
      <ol aria-label={copy.goalForm.stepsLabel} className="flex items-center gap-2 md:gap-2.5">
        {STEPS.map((_, index) => {
          const done = index < step;
          const current = index === step;
          const active = index <= step;
          const clickable = !current && index <= reached;
          const name = copy.goalForm.stepNames[index];
          const dot = (
            <span className="flex items-center gap-1.5 md:gap-2">
              <span
                className={cn(
                  "flex size-[26px] shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold md:size-[30px] md:text-[13px]",
                  "motion-safe:transition motion-safe:duration-300",
                  active ? "bg-primary text-white" : "bg-neutral-bg text-muted",
                  current && "ring-4 ring-primary-bg",
                )}
              >
                {done ? <IconCheck size={14} stroke={3} aria-hidden className="motion-safe:animate-step-check" /> : index + 1}
              </span>
              <span
                aria-hidden
                className={cn(
                  "text-[12px] md:text-[13px]",
                  current ? "font-bold text-ink" : "font-semibold text-muted max-md:hidden",
                )}
              >
                {name}
              </span>
            </span>
          );
          return (
            <li key={index} aria-current={current ? "step" : undefined} className="flex flex-1 items-center gap-2 last:flex-none md:gap-2.5">
              {clickable ? (
                <button
                  type="button"
                  onClick={() => onGoTo(index)}
                  aria-label={copy.goalForm.goToStep(index + 1)}
                  className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {dot}
                </button>
              ) : (
                <span aria-label={`${name}, ${copy.goalForm.stepOf(index + 1, STEPS.length)}`}>{dot}</span>
              )}
              {index < LAST && (
                <span aria-hidden className="relative h-0.5 flex-1 overflow-hidden rounded-full bg-line">
                  {/* Garis terisi dari kiri saat maju, menyusut saat mundur. */}
                  <span
                    className={cn(
                      "absolute inset-0 origin-left rounded-full bg-primary motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out",
                      index < step ? "scale-x-100" : "scale-x-0",
                    )}
                  />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sr-only">{copy.goalForm.stepOf(step + 1, STEPS.length)}</p>
    </div>
  );
}
