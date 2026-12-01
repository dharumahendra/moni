/** Skema form transaksi. Aturan disamakan dengan backend/src/validators/transactions.js. */

import { z } from "zod";
import { API_AMOUNT_PATTERN, amountInputToApi } from "@/lib/amount";
import { todayWIB } from "@/lib/format";

export const transactionFormSchema = z.object({
  type: z.enum(["EXPENSE", "INCOME"], { error: "Pilih jenis transaksi" }),
  // Input bergaya Indonesia ("45.000") diubah ke format API ("45000").
  amount: z
    .string()
    .min(1, { error: "Nominal wajib diisi", abort: true })
    .transform(amountInputToApi)
    .pipe(
      z
        .string()
        .regex(API_AMOUNT_PATTERN, { error: "Nominal maksimal 12 digit dengan 2 angka desimal", abort: true })
        .refine((value) => Number(value) > 0, "Nominal harus lebih dari 0"),
    ),
  /** "" = tanpa kategori. */
  categoryId: z.string(),
  description: z.string().trim().max(255, "Deskripsi maksimal 255 karakter"),
  date: z
    .string()
    .min(1, { error: "Tanggal wajib diisi", abort: true })
    // Transaksi dicatat setelah terjadi; backend menolak tanggal di masa depan (WIB).
    .refine((date) => date <= todayWIB(), "Tanggal tidak boleh di masa depan"),
});

export type TransactionFormInput = z.input<typeof transactionFormSchema>;
export type TransactionFormOutput = z.output<typeof transactionFormSchema>;

export const transactionFormFields = ["type", "amount", "categoryId", "description", "date"] as const;
