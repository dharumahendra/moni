import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/requireAuth.js';
import { createCsvUploadService } from '../services/csvUploadService.js';
import { paginationQuery } from '../validators/common.js';

const listQuerySchema = z.object(paginationQuery);

// FR-04: riwayat upload CSV milik user. Upload baru dibuat lewat POST /transactions/upload-csv.
export function createCsvUploadRouter({ prisma, config }) {
  const router = Router();
  const csvUploadService = createCsvUploadService({ prisma });

  router.use(requireAuth({ config }));

  router.get('/', async (req, res) => {
    const { uploads, meta } = await csvUploadService.list(req.user.id, listQuerySchema.parse(req.query));
    res.json({ data: { uploads }, meta });
  });

  // Menghapus upload beserta seluruh transaksi CSV-nya; transaksi manual tidak tersentuh.
  router.delete('/:id', async (req, res) => {
    await csvUploadService.remove(req.user.id, req.params.id);
    res.status(204).end();
  });

  return router;
}
