import { z } from 'zod';
import { paginationQuery } from './common.js';

export const listAlertsQuerySchema = z.object({
  // Query string selalu string: terima "true"/"false" saja, bukan coerce (yang menganggap "false" = true).
  isRead: z
    .enum(['true', 'false'], { error: 'isRead harus true atau false' })
    .transform((value) => value === 'true')
    .optional(),
  goalId: z.uuid({ error: 'goalId harus UUID yang valid' }).optional(),
  ...paginationQuery,
});
