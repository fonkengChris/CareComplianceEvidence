import { isAssignmentScoped, isHistoryWindowed } from '@care/shared';
import type { RequestHandler } from 'express';
import { isStaffAssigned } from '../services/staff-assignment.service';
import { isWithinStaffWindow, planScope } from '../services/week-plan.service';

/**
 * Guard for the staff recording endpoints. STAFF and KEY_WORKER may only act on plans within the
 * recent-weeks window (`isWithinStaffWindow`); STAFF additionally only for service users in their
 * supervision group (direct link or active-shift home). KEY_WORKER is supervisory and reaches
 * every service user without a shift; MANAGER bypasses both. Resolves the plan (`:id`) to its
 * service user and week. Assumes requireAuth ran first so `req.user` is set. Enforced HERE on the
 * server, not just in the UI (CLAUDE.md).
 */
export const requireAssignment: RequestHandler = async (req, res, next) => {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  // Managers (and any non-staff caller that reaches here) are not windowed or scoped.
  if (!isHistoryWindowed(user.role)) {
    next();
    return;
  }

  const scope = await planScope(String(req.params.id));
  if (scope === null) {
    res.status(404).json({ error: 'Week plan not found' });
    return;
  }
  // Older weeks are outside staff reach (GDPR minimisation) — hidden as not found.
  if (!isWithinStaffWindow(scope.weekCommencing)) {
    res.status(404).json({ error: 'Week plan not found' });
    return;
  }
  if (isAssignmentScoped(user.role) && !(await isStaffAssigned(user.sub, scope.serviceUserId))) {
    res.status(403).json({
      error: 'Not assigned to this service user — if they live at your home, start a shift first',
    });
    return;
  }
  next();
};
