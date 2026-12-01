import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';

// FR-12: daftar kategori standar. Datanya statis (hanya berubah lewat seed saat deploy),
// jadi di-cache di memori setelah query pertama yang berhasil.
export function createCategoryRouter({ prisma, config }) {
  const router = Router();
  let cache = null;

  router.use(requireAuth({ config }));

  router.get('/', async (req, res) => {
    if (!cache) {
      const categories = await prisma.category.findMany({ orderBy: [{ type: 'asc' }, { name: 'asc' }] });
      // Tabel kosong (seed belum jalan) tidak di-cache supaya langsung terisi setelah seed.
      if (categories.length > 0) cache = categories;
      return res.json({ data: { categories } });
    }

    res.json({ data: { categories: cache } });
  });

  return router;
}
