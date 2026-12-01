// Isi data referensi (kategori standar FR-12). Dijalankan otomatis setelah
// `prisma migrate deploy` saat container start, atau manual lewat `npm run db:seed`.
import { PrismaClient } from '@prisma/client';
import { STANDARD_CATEGORIES, seedCategories } from '../src/lib/categories.js';

const prisma = new PrismaClient();

try {
  await seedCategories(prisma);
  console.log(`Seed selesai: ${STANDARD_CATEGORIES.length} kategori standar`);
} finally {
  await prisma.$disconnect();
}
