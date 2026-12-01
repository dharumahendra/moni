/** Skema form target. Aturan disamakan dengan backend/src/validators/goals.js. */

import { z } from "zod";
import { API_AMOUNT_PATTERN, amountInputToApi } from "@/lib/amount";
import { todayWIB } from "@/lib/format";
import { SUPPORTED_CURRENCIES } from "@/types/api";

export const goalFormSchema = z.object({
  destinationCountry: z.string().trim().max(100, "Negara tujuan maksimal 100 karakter"),
  targetCurrency: z.enum(SUPPORTED_CURRENCIES, { error: "Pilih mata uang tujuan" }),
  targetDate: z
    .string()
    .min(1, { error: "Tanggal keberangkatan wajib diisi", abort: true })
    // Backend membandingkan dengan tanggal hari ini menurut WIB.
    .refine((date) => date > todayWIB(), "Tanggal keberangkatan harus setelah hari ini"),
  // Input bergaya Indonesia ("25.000,50") diubah ke format API ("25000.50").
  targetAmount: z
    .string()
    .min(1, "Dana yang dibutuhkan wajib diisi")
    .transform(amountInputToApi)
    .pipe(
      z
        .string()
        .regex(API_AMOUNT_PATTERN, { error: "Dana maksimal 12 digit dengan 2 angka desimal", abort: true })
        .refine((value) => Number(value) > 0, "Dana yang dibutuhkan harus lebih dari 0"),
    ),
});

/** Nilai mentah di form (sebelum transform). */
export type GoalFormInput = z.input<typeof goalFormSchema>;
/** Nilai setelah validasi, siap dikirim ke API. */
export type GoalFormOutput = z.output<typeof goalFormSchema>;

export const goalFormFields = ["destinationCountry", "targetCurrency", "targetDate", "targetAmount"] as const;
