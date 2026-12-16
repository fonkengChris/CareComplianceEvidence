import { STAFF_PERFORMANCE_MAX_DAYS, staffPerformanceQuerySchema } from '@care/shared';
import type { Request, Response } from 'express';
import * as staffPerformanceService from '../services/staff-performance.service';

/**
 * Staff performance controller: HTTP glue only (CLAUDE.md layering). Validates `from`/`to`
 * (inclusive, from ≤ to, at most a year) and the optional `homeId`; MANAGER is enforced by the
 * route middleware.
 */
export async function getStaffPerformance(req: Request, res: Response): Promise<void> {
  const parsed = staffPerformanceQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected from and to as YYYY-MM-DD, and an optional homeId' });
    return;
  }
  const { from, to, homeId } = parsed.data;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (days < 0 || days >= STAFF_PERFORMANCE_MAX_DAYS) {
    res
      .status(400)
      .json({ error: `from must be on or before to, within ${STAFF_PERFORMANCE_MAX_DAYS} days` });
    return;
  }
  res.json(await staffPerformanceService.getStaffPerformance(from, to, homeId ?? null));
}
