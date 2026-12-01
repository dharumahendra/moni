import { z } from 'zod';

// Tanggal hari ini (YYYY-MM-DD) menurut WIB, karena pengguna MONI berada di Indonesia
// dan server cloud biasanya berjalan di UTC.
export function todayInJakarta(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(now);
}

// Nominal uang dikirim sebagai string (disarankan) atau number, lalu disimpan sebagai string
// supaya Prisma menyimpannya ke kolom Decimal(14, 2) tanpa melewati aritmatika float.
// `label` dipakai di pesan error, mis. "Nominal target" / "Nominal transaksi".
export function positiveAmount(label) {
  return z
    .union([z.string().trim(), z.number()], { error: `${label} wajib diisi` })
    .transform(String)
    .pipe(
      z
        .string()
        // `abort` supaya nominal yang formatnya salah tidak ikut dicek "> 0" (pesan dobel).
        .regex(/^\d{1,12}(\.\d{1,2})?$/, {
          error: `${label} harus angka positif dengan maksimal 2 angka desimal`,
          abort: true,
        })
        .refine((value) => Number(value) > 0, `${label} harus lebih dari 0`),
    );
}

// Parameter pagination standar: `{ data, meta: { page, perPage, total } }` (BACKEND_DEVOPS_PLAN M7.1).
export const paginationQuery = {
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100, 'perPage maksimal 100').default(20),
};
