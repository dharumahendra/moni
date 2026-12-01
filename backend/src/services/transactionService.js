import { HttpError } from '../lib/errors.js';
import { findOwnedOrThrow } from '../lib/ownership.js';

// Field yang berasal dari mutasi bank. Transaksi hasil CSV (FR-04) hanya boleh diubah
// kategori/deskripsinya, supaya data tetap konsisten dengan file mutasi aslinya.
const CSV_LOCKED_FIELDS = ['date', 'amount', 'type'];

const toDate = (value) => new Date(`${value}T00:00:00Z`);

// Nominal sebagai string (presisi Decimal utuh), tanggal tanpa jam (kolom @db.Date).
export function toTransactionResponse(transaction) {
  const { category } = transaction;
  return {
    id: transaction.id,
    date: new Date(transaction.date).toISOString().slice(0, 10),
    amount: transaction.amount.toString(),
    type: transaction.type,
    categoryId: transaction.categoryId ?? null,
    category: category ? { id: category.id, name: category.name, type: category.type } : null,
    description: transaction.description ?? null,
    source: transaction.source,
    csvUploadId: transaction.csvUploadId ?? null,
    createdAt: transaction.createdAt,
  };
}

function toTransactionData(input) {
  const { date, ...rest } = input;
  return date ? { ...rest, date: toDate(date) } : rest;
}

// FR-03: transaksi manual. Semua query difilter userId dari token, bukan dari body.
export function createTransactionService({ prisma }) {
  const findOwned = (userId, id) => findOwnedOrThrow(prisma.transaction, { id, userId, resource: 'Transaksi' });

  // Kategori bersifat global (bukan milik user), cukup dicek keberadaannya.
  async function assertCategoryExists(categoryId) {
    if (!categoryId) return;
    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      throw new HttpError(400, 'UNKNOWN_CATEGORY', 'Kategori tidak ditemukan', [
        { field: 'categoryId', message: 'Kategori tidak ditemukan' },
      ]);
    }
  }

  return {
    async create(userId, input) {
      await assertCategoryExists(input.categoryId);
      const transaction = await prisma.transaction.create({
        data: { ...toTransactionData(input), userId, source: 'MANUAL' },
        include: { category: true },
      });
      return toTransactionResponse(transaction);
    },

    async list(userId, { from, to, type, categoryId, page, perPage }) {
      const where = {
        userId,
        ...((from || to) && { date: { ...(from && { gte: toDate(from) }), ...(to && { lte: toDate(to) }) } }),
        ...(type && { type }),
        ...(categoryId && { categoryId }),
      };

      const [transactions, total] = await Promise.all([
        prisma.transaction.findMany({
          where,
          include: { category: true },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          skip: (page - 1) * perPage,
          take: perPage,
        }),
        prisma.transaction.count({ where }),
      ]);

      return { transactions: transactions.map(toTransactionResponse), meta: { page, perPage, total } };
    },

    async get(userId, id) {
      await findOwned(userId, id);
      return toTransactionResponse(await prisma.transaction.findUnique({ where: { id }, include: { category: true } }));
    },

    async update(userId, id, input) {
      const transaction = await findOwned(userId, id);

      const lockedFields = CSV_LOCKED_FIELDS.filter((field) => field in input);
      if (transaction.source === 'CSV' && lockedFields.length > 0) {
        throw new HttpError(409, 'CSV_TRANSACTION_LOCKED', 'Transaksi dari mutasi CSV hanya bisa diubah kategori dan deskripsinya', {
          lockedFields,
        });
      }

      await assertCategoryExists(input.categoryId);
      const updated = await prisma.transaction.update({
        where: { id: transaction.id },
        data: toTransactionData(input),
        include: { category: true },
      });
      return toTransactionResponse(updated);
    },

    async remove(userId, id) {
      const transaction = await findOwned(userId, id);
      await prisma.transaction.delete({ where: { id: transaction.id } });
    },
  };
}
