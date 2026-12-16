import { Router } from 'express';
import * as staffPerformanceController from '../controllers/staff-performance.controller';
import { requireAuth, requireRole } from '../middleware/auth';

/**
 * Staff performance metrics — MANAGER only (it is staff data, not resident records). Enforced
 * here on the server, not just by hiding the nav link (CLAUDE.md).
 */
export const staffPerformanceRouter = Router();

staffPerformanceRouter.get(
  '/',
  requireAuth,
  requireRole('MANAGER'),
  staffPerformanceController.getStaffPerformance,
);
