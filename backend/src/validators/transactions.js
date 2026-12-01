import { z } from 'zod';
import { paginationQuery, positiveAmount, todayInJakarta } from './common.js';

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE'];

const transactionType = z
  .string({ error: 'Jenis transaksi wajib diisi' })
  .trim()
  .toUpperCase()
  .pipe(z.enum(TRANSACTION_TYPES, { error: 'Jenis transaksi harus INCOME atau EXPENSE' }));

const isoDate = (label) => z.iso.date({ error: `${label} harus berformat YYYY-MM-DD` });

const transactionFields = {
  // Transaksi dicatat setelah terjadi, jadi tanggal di masa depan ditolak (WIB).
  date: isoDate('Tanggal transaksi').refine((date) => date <= todayInJakarta(), 'Tanggal transaksi tidak boleh di masa depan'),
  amount: positiveAmount('Nominal transaksi'),
  type: transactionType,
  categoryId: z.uuid({ error: 'categoryId harus UUID yang valid' }).nullable().optional(),
  description: z.string().trim().max(255, 'Deskripsi maksimal 255 karakter').nullable().optional(),
};

// `userId` dan `source` tidak diterima dari body: userId selalu dari token, source selalu MANUAL.
export const createTransactionSchema = z.object(transactionFields);

export const updateTransactionSchema = z
  .object(transactionFields)
  .partial()
  .refine((input) => Object.keys(input).length > 0, 'Kirim minimal satu field yang ingin diubah');

export const listTransactionsQuerySchema = z
  .object({
    from: isoDate('Parameter from').optional(),
    to: isoDate('Parameter to').optional(),
    type: transactionType.optional(),
    categoryId: z.uuid({ error: 'categoryId harus UUID yang valid' }).optional(),
    ...paginationQuery,
  })
  .refine(({ from, to }) => !from || !to || from <= to, { error: 'Parameter from harus sebelum atau sama dengan to', path: ['from'] });
