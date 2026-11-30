import { Router } from 'express';
import * as templateController from '../controllers/week-plan-template.controller';
import { requireAuth, requireRole } from '../middleware/auth';
import { requireAssignment } from '../middleware/require-assignment';

/**
 * Week-plan-template routes. A template is a planning aid for MANAGER and KEY_WORKER
 * (supervisory); staff record against the generated weeks, not the template, and auditors read
 * the weeks/reports — enforced here, not just in the UI (CLAUDE.md). Saving a week as the
 * template is history-windowed for key workers by the assignment guard. Routes are keyed by
 * `serviceUserId` since a template is 1:1 with a service user. `from-week/:id`
 * leads with a literal segment so it never shadows `/:serviceUserId`.
 */
export const weekPlanTemplateRouter = Router();

const canManage = requireRole('KEY_WORKER', 'MANAGER');

weekPlanTemplateRouter.get(
  '/:serviceUserId',
  requireAuth,
  canManage,
  templateController.getForServiceUser,
);
weekPlanTemplateRouter.put(
  '/:serviceUserId/day-entries',
  requireAuth,
  canManage,
  templateController.replaceEntries,
);
weekPlanTemplateRouter.post(
  '/:serviceUserId/generate',
  requireAuth,
  canManage,
  templateController.generate,
);
weekPlanTemplateRouter.post(
  '/from-week/:id',
  requireAuth,
  canManage,
  requireAssignment,
  templateController.saveFromWeek,
);
