import { suggestCategory } from '../lib/csvCategorizer.js';
import { HttpError } from '../lib/errors.js';
import { findOwnedOrThrow } from '../lib/ownership.js';
import { parseBankCsv } from './csvParser.js';

// Laporan error per baris dibatasi supaya response tetap kecil untuk file yang rusak total.
const MAX_REPORTED_ERRORS = 100;

const toDate = (value) => new Date(`${value}T00:00:00Z`);
const isoDate = (date) => new Date(date).toISOString().slice(0, 10);
const normalizeAmount = (value) => {
  const text = value.toString();
  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
};
const duplicateKey = ({ date, amount, type, description }) => [date, normalizeAmount(amount), type, description ?? ''].join('|');

// Ekspor mutasi dari Excel/Windows kadang bukan UTF-8 (Windows-1252). Coba UTF-8 ketat dulu.
function decodeCsv(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('latin1').decode(buffer);
  }
}

function toUploadResponse(upload) {
  return {
    id: upload.id,
    fileName: upload.fileName,
    status: upload.status,
    uploadedAt: upload.uploadedAt,
    transactionCount: upload._count?.transactions ?? 0,
  };
}

// FR-04: unggah mutasi rekening CSV. File mentah tidak disimpan (keputusan privasi Worksheet
// Week 1) — hanya baris transaksi hasil parsing, dengan source = CSV dan csvUploadId.
export function createCsvUploadService({ prisma }) {
  // Mengunggah file yang sama (atau rentang mutasi yang tumpang tindih) dua kali tidak boleh
  // menggandakan pemasukan/pengeluaran, karena saldo langsung dipakai kalkulasi target harian
  // (FR-07). Pencocokan berbasis jumlah: dua kopi dengan nominal sama di hari yang sama tetap
  // tersimpan dua-duanya, hanya salinan dari upload sebelumnya yang dilewati.
  async function dropDuplicates(userId, rows) {
    const dates = rows.map((row) => row.date).sort();
    const existing = await prisma.transaction.findMany({
      where: { userId, source: 'CSV', date: { gte: toDate(dates[0]), lte: toDate(dates.at(-1)) } },
      select: { date: true, amount: true, type: true, description: true },
    });

    const remaining = new Map();
    for (const trx of existing) {
      const key = duplicateKey({ ...trx, date: isoDate(trx.date) });
      remaining.set(key, (remaining.get(key) ?? 0) + 1);
    }

    const fresh = [];
    const duplicates = [];
    for (const row of rows) {
      const key = duplicateKey(row);
      if (remaining.get(key) > 0) {
        remaining.set(key, remaining.get(key) - 1);
        duplicates.push({ row: row.row, reason: 'Duplikat: transaksi yang sama sudah tersimpan dari upload sebelumnya' });
      } else {
        fresh.push(row);
      }
    }
    return { fresh, duplicates };
  }

  async function categoryIdsByName() {
    const categories = await prisma.category.findMany({ select: { id: true, name: true } });
    return new Map(categories.map((category) => [category.name, category.id]));
  }

  return {
    async upload(userId, { fileName, buffer }) {
      const { rows, errors: invalid } = parseBankCsv(decodeCsv(buffer));
      const { fresh, duplicates } = rows.length > 0 ? await dropDuplicates(userId, rows) : { fresh: [], duplicates: [] };
      const errors = [...invalid, ...duplicates].sort((a, b) => a.row - b.row);

      if (fresh.length === 0) {
        throw new HttpError(422, 'CSV_NO_NEW_TRANSACTIONS', 'Tidak ada transaksi baru yang bisa disimpan dari file ini', {
          skipped: errors.length,
          errors: errors.slice(0, MAX_REPORTED_ERRORS),
        });
      }

      const categoryIds = await categoryIdsByName();
      const upload = await prisma.csvUpload.create({ data: { userId, fileName, status: 'PROCESSING' } });

      let categorized = 0;
      const data = fresh.map(({ date, amount, type, description }) => {
        const categoryId = categoryIds.get(suggestCategory(description, type)) ?? null;
        if (categoryId) categorized += 1;
        return { userId, csvUploadId: upload.id, source: 'CSV', date: toDate(date), amount, type, description, categoryId };
      });

      try {
        // Semua baris masuk atau tidak sama sekali, bersama perubahan status upload.
        await prisma.$transaction([
          prisma.transaction.createMany({ data }),
          prisma.csvUpload.update({ where: { id: upload.id }, data: { status: 'COMPLETED' } }),
        ]);
      } catch (err) {
        await prisma.csvUpload.update({ where: { id: upload.id }, data: { status: 'FAILED' } }).catch(() => {});
        throw err;
      }

      return {
        uploadId: upload.id,
        fileName,
        status: 'COMPLETED',
        inserted: data.length,
        categorized,
        uncategorized: data.length - categorized,
        skipped: errors.length,
        errors: errors.slice(0, MAX_REPORTED_ERRORS),
      };
    },

    async list(userId, { page, perPage }) {
      const where = { userId };
      const [uploads, total] = await Promise.all([
        prisma.csvUpload.findMany({
          where,
          include: { _count: { select: { transactions: true } } },
          orderBy: { uploadedAt: 'desc' },
          skip: (page - 1) * perPage,
          take: perPage,
        }),
        prisma.csvUpload.count({ where }),
      ]);
      return { uploads: uploads.map(toUploadResponse), meta: { page, perPage, total } };
    },

    // Hapus upload beserta transaksi CSV-nya, tanpa menyentuh transaksi manual (NFR Portabilitas Data).
    async remove(userId, id) {
      const upload = await findOwnedOrThrow(prisma.csvUpload, { id, userId, resource: 'Upload CSV' });
      const [{ count }] = await prisma.$transaction([
        prisma.transaction.deleteMany({ where: { csvUploadId: upload.id, userId, source: 'CSV' } }),
        prisma.csvUpload.delete({ where: { id: upload.id } }),
      ]);
      return { deletedTransactions: count };
    },
  };
}
