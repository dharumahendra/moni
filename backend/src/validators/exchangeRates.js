import { z } from 'zod';

// Query param datang sebagai string, jadi field angka wajib pakai z.coerce.
// Batasan horizon/window disamakan dengan ml-service/app/schemas.py supaya pesan error
// konsisten dan request yang pasti ditolak ml-service sudah ditolak lebih dulu di sini.
export const forecastQuerySchema = z.object({
  target: z
    .string()
    .trim()
    .min(1, 'target wajib diisi (contoh: AUD)')
    .transform((value) => value.toUpperCase()),
  horizon: z.coerce.number().int().min(1).max(30).default(7),
  model: z.enum(['linear_regression', 'moving_average']).default('linear_regression'),
  window: z.coerce.number().int().min(2).max(60).default(7),
});

// Riwayat kurs untuk sparkline: N hari kalender terakhir (kurs tidak terbit di akhir pekan/libur,
// jadi jumlah titik bisa lebih sedikit dari `days`).
export const historyQuerySchema = z.object({
  target: z
    .string({ error: 'target wajib diisi (contoh: AUD)' })
    .trim()
    .min(1, 'target wajib diisi (contoh: AUD)')
    .transform((value) => value.toUpperCase()),
  days: z.coerce.number().int().min(2).max(730).default(30),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD');
const formatDate = (date) => date.toISOString().slice(0, 10);

function twoYearsAgo() {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - 2);
  return formatDate(date);
}

// Default sama dengan scripts/backfillExchangeRates.js: 2 tahun terakhir sampai hari ini.
export const backfillBodySchema = z
  .object({
    from: isoDate.default(twoYearsAgo),
    to: isoDate.default(() => formatDate(new Date())),
  })
  .refine(({ from, to }) => from <= to, { message: '`from` tidak boleh setelah `to`', path: ['from'] });
