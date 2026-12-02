import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { createBurnDownService } from '../services/burnDownService.js';
import { createDashboardService } from '../services/dashboardService.js';
import { createGoalService } from '../services/goalService.js';
import { createSavingCalculationService } from '../services/savingCalculationService.js';
import { burnDownQuerySchema, createGoalSchema, listGoalsQuerySchema, updateGoalSchema } from '../validators/goals.js';

// FR-02: kelola target keberangkatan. Semua endpoint butuh login, dan goal milik user
// lain dibalas 404 (lihat src/lib/ownership.js).
export function createGoalRouter({ prisma, config }) {
  const router = Router();
  const goalService = createGoalService({ prisma });
  const savingCalculationService = createSavingCalculationService({ prisma, config });
  const dashboardService = createDashboardService({ prisma, config, savingCalculation: savingCalculationService });
  const burnDownService = createBurnDownService({ prisma, config, savingCalculation: savingCalculationService });

  router.use(requireAuth({ config }));

  router.post('/', async (req, res) => {
    const goal = await goalService.create(req.user.id, createGoalSchema.parse(req.body));
    res.status(201).json({ data: { goal } });
  });

  router.get('/', async (req, res) => {
    const goals = await goalService.list(req.user.id, listGoalsQuerySchema.parse(req.query));
    res.json({ data: { goals } });
  });

  router.get('/:id', async (req, res) => {
    const goal = await goalService.get(req.user.id, req.params.id);
    res.json({ data: { goal } });
  });

  // FR-07: target tabungan harian terkini. Dihitung ulang setiap request (lalu di-upsert
  // ke SavingCalculation hari ini), jadi transaksi yang baru dicatat langsung berpengaruh.
  router.get('/:id/saving-calculation', async (req, res) => {
    const savingCalculation = await savingCalculationService.getForUser(req.user.id, req.params.id);
    res.json({ data: { savingCalculation } });
  });

  // FR-08: seluruh data halaman dashboard dalam satu request.
  router.get('/:id/dashboard', async (req, res) => {
    const dashboard = await dashboardService.getForUser(req.user.id, req.params.id);
    res.json({ data: { dashboard } });
  });

  // FR-09: seri waktu sisa kebutuhan dana (ideal / actual / projected) untuk burn-down chart.
  router.get('/:id/burn-down-chart', async (req, res) => {
    const burnDownChart = await burnDownService.getForUser(req.user.id, req.params.id, burnDownQuerySchema.parse(req.query));
    res.json({ data: { burnDownChart } });
  });

  router.put('/:id', async (req, res) => {
    const goal = await goalService.update(req.user.id, req.params.id, updateGoalSchema.parse(req.body));
    res.json({ data: { goal } });
  });

  router.delete('/:id', async (req, res) => {
    await goalService.cancel(req.user.id, req.params.id);
    res.status(204).end();
  });

  return router;
}
