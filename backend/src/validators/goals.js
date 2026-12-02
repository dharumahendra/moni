import { z } from 'zod';
import { SUPPORTED_CURRENCIES } from '../lib/currencies.js';
import { positiveAmount, todayInJakarta } from './common.js';

export const GOAL_STATUSES = ['ACTIVE', 'ACHIEVED', 'CANCELLED'];

// Diekspor ulang supaya import lama (`validators/goals.js`) tetap berfungsi.
export { todayInJakarta };

const amount = positiveAmount('Nominal target');

const goalFields = {
  destinationCountry: z.string().trim().min(1).max(100, 'Negara tujuan maksimal 100 karakter').nullable().optional(),
  targetCurrency: z
    .string({ error: 'Mata uang target wajib diisi' })
    .trim()
    .toUpperCase()
    .pipe(z.enum(SUPPORTED_CURRENCIES, { error: `Mata uang harus salah satu dari: ${SUPPORTED_CURRENCIES.join(', ')}` })),
  targetDate: z
    .iso.date({ error: 'Tanggal target harus berformat YYYY-MM-DD' })
    .refine((date) => date > todayInJakarta(), 'Tanggal target harus di masa depan'),
  targetAmount: amount,
};

export const createGoalSchema = z.object(goalFields);

// PUT bersifat parsial: cukup kirim field yang berubah. `status` sengaja tidak bisa diubah
// di sini; pembatalan lewat DELETE dan ACHIEVED nanti ditentukan engine kalkulasi (FR-07).
export const updateGoalSchema = z
  .object(goalFields)
  .partial()
  .refine((input) => Object.keys(input).length > 0, 'Kirim minimal satu field yang ingin diubah');

export const BURN_DOWN_RANGES = ['30d', '90d', 'all'];

// Rentang histori (garis actual) yang ditampilkan; proyeksi ke depan selalu sampai targetDate.
export const burnDownQuerySchema = z.object({
  range: z.enum(BURN_DOWN_RANGES, { error: `range harus salah satu dari: ${BURN_DOWN_RANGES.join(', ')}` }).default('90d'),
});

export const listGoalsQuerySchema = z.object({
  status: z.string().trim().toUpperCase().pipe(z.enum(GOAL_STATUSES)).optional(),
});
