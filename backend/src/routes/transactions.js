import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { createTransactionService } from '../services/transactionService.js';
import {
  createTransactionSchema,
  listTransactionsQuerySchema,
  updateTransactionSchema,
} from '../validators/transactions.js';

// FR-03: catat transaksi manual. Semua endpoint butuh login, dan transaksi milik user
// lain dibalas 404 (lihat src/lib/ownership.js).
export function createTransactionRouter({ prisma, config }) {
  const router = Router();
  const transactionService = createTransactionService({ prisma });

  router.use(requireAuth({ config }));

  router.post('/', async (req, res) => {
    const transaction = await transactionService.create(req.user.id, createTransactionSchema.parse(req.body));
    res.status(201).json({ data: { transaction } });
  });

  router.get('/', async (req, res) => {
    const { transactions, meta } = await transactionService.list(req.user.id, listTransactionsQuerySchema.parse(req.query));
    res.json({ data: { transactions }, meta });
  });

  router.get('/:id', async (req, res) => {
    const transaction = await transactionService.get(req.user.id, req.params.id);
    res.json({ data: { transaction } });
  });

  router.put('/:id', async (req, res) => {
    const transaction = await transactionService.update(req.user.id, req.params.id, updateTransactionSchema.parse(req.body));
    res.json({ data: { transaction } });
  });

  router.delete('/:id', async (req, res) => {
    await transactionService.remove(req.user.id, req.params.id);
    res.status(204).end();
  });

  return router;
}
