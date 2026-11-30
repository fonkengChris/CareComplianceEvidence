import { homeAssignmentCreateSchema, staffAssignmentCreateSchema } from '@care/shared';
import type { Request, Response } from 'express';
import * as homeAssignmentService from '../services/home-assignment.service';
import * as serviceUserService from '../services/service-user.service';
import * as staffAssignmentService from '../services/staff-assignment.service';

/**
 * Staff-assignment controllers: HTTP glue only — validate, call the service, map to
 * status codes (CLAUDE.md layering). `me` is available to STAFF/MANAGER (the caller's
 * own supervision group); the write/list-by-service-user routes are MANAGER-only,
 * enforced by route middleware.
 */

/**
 * GET /assignments/me — the service users the caller currently supervises. A KEY_WORKER is
 * supervisory and covers every active service user (no assignment or shift needed).
 */
export async function me(req: Request, res: Response): Promise<void> {
  if (req.user!.role === 'KEY_WORKER') {
    res.json(await serviceUserService.listServiceUsers({ active: true }));
    return;
  }
  const rows = await staffAssignmentService.listAssignmentsForStaff(req.user!.sub);
  res.json(rows);
}

/** GET /assignments/service-user/:serviceUserId — staff assigned to a service user. */
export async function listForServiceUser(req: Request, res: Response): Promise<void> {
  const rows = await staffAssignmentService.listStaffForServiceUser(
    String(req.params.serviceUserId),
  );
  res.json(rows);
}

/** POST /assignments — add a staff member to a service user's group until `endsAt`, or renew. */
export async function create(req: Request, res: Response): Promise<void> {
  const parsed = staffAssignmentCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assignment' });
    return;
  }
  const { staffId, serviceUserId, endsAt } = parsed.data;
  const result = await staffAssignmentService.assign(
    staffId,
    serviceUserId,
    new Date(endsAt),
    req.user!.sub,
  );
  if (result === 'not-found') {
    res.status(404).json({ error: 'Staff member not found' });
    return;
  }
  res.status(204).end();
}

/** DELETE /assignments/service-user/:serviceUserId/staff/:staffId — remove. Idempotent. */
export async function remove(req: Request, res: Response): Promise<void> {
  await staffAssignmentService.unassign(
    String(req.params.staffId),
    String(req.params.serviceUserId),
    req.user!.sub,
  );
  res.status(204).end();
}

/** GET /assignments/home/:homeId — staff assigned to a home. */
export async function listForHome(req: Request, res: Response): Promise<void> {
  res.json(await homeAssignmentService.listStaffForHome(String(req.params.homeId)));
}

/** GET /assignments/my-homes — the homes the caller (staff/manager) belongs to. */
export async function myHomes(req: Request, res: Response): Promise<void> {
  res.json(await homeAssignmentService.listHomesForStaff(req.user!.sub));
}

/** POST /assignments/home — add a staff member to a home. Idempotent. */
export async function createHomeAssignment(req: Request, res: Response): Promise<void> {
  const parsed = homeAssignmentCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assignment' });
    return;
  }
  await homeAssignmentService.assignHome(parsed.data.staffId, parsed.data.homeId);
  res.status(204).end();
}

/** DELETE /assignments/home/:homeId/staff/:staffId — remove. Idempotent. */
export async function removeHomeAssignment(req: Request, res: Response): Promise<void> {
  await homeAssignmentService.unassignHome(String(req.params.staffId), String(req.params.homeId));
  res.status(204).end();
}
