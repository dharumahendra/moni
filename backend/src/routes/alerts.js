import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { createAlertService } from '../services/alertService.js';
import { listAlertsQuerySchema } from '../validators/alerts.js';

// FR-10/FR-11: Smart Alert milik user (lewat goal-nya). Alert milik user lain dibalas 404.
export function createAlertRouter({ prisma, config }) {
  const router = Router();
  const alertService = createAlertService({ prisma });

  router.use(requireAuth({ config }));

  router.get('/', async (req, res) => {
    const { alerts, meta } = await alertService.list(req.user.id, listAlertsQuerySchema.parse(req.query));
    res.json({ data: { alerts }, meta });
  });

  router.patch('/:id/read', async (req, res) => {
    const alert = await alertService.markRead(req.user.id, req.params.id);
    res.json({ data: { alert } });
  });

  router.get('/:id/recommendations', async (req, res) => {
    const recommendations = await alertService.recommendations(req.user.id, req.params.id);
    res.json({ data: { recommendations } });
  });

  return router;
}
