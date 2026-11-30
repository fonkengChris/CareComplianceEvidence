import { z } from 'zod';

/**
 * Enum value tuples — the single source of truth shared by the Drizzle `pgEnum`
 * definitions (server `db/schema.ts`) and the Zod `z.enum` schemas below, so the
 * two can never drift. Values are stable SCREAMING_SNAKE codes; human-readable
 * display labels ("Partially completed") are a client concern, not stored here.
 *
 * `as const` is required so both `z.enum(...)` and `pgEnum(name, ...)` accept the
 * tuples as literal unions. Keep this file dependency-free (no imports from other
 * domain files) to avoid import cycles through the barrel.
 */
/**
 * KEY_WORKER is a supervisory staff member: they record like STAFF and read reports, across every
 * home and service user, without needing an on-site shift (no assignment or check-in code).
 */
export const ROLES = ['STAFF', 'KEY_WORKER', 'MANAGER', 'AUDITOR'] as const;
export const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
export const OUTCOMES = [
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'REFUSED',
  'MISSED',
  'CANCELLED',
  'OTHER',
] as const;
/** Lifecycle of an auditor's request to audit one service user's records. */
export const ACCESS_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'REVOKED'] as const;

export const roleSchema = z.enum(ROLES);
export const weekdaySchema = z.enum(WEEKDAYS);
export const outcomeSchema = z.enum(OUTCOMES);
export const accessRequestStatusSchema = z.enum(ACCESS_REQUEST_STATUSES);

export type Role = z.infer<typeof roleSchema>;
export type Weekday = z.infer<typeof weekdaySchema>;
export type Outcome = z.infer<typeof outcomeSchema>;
export type AccessRequestStatus = z.infer<typeof accessRequestStatusSchema>;

/**
 * Whether a role's reach is limited to its assigned service users (direct + active-shift home
 * union). Only STAFF is; KEY_WORKER and MANAGER cover everyone (KEY_WORKER is supervisory) and
 * AUDITOR is scoped by manager-assigned access instead.
 */
export function isAssignmentScoped(role: Role): boolean {
  return role === 'STAFF';
}

/**
 * Whether a role only opens/records week plans from the recent-weeks window (GDPR minimisation,
 * `STAFF_HISTORY_WEEKS`). STAFF and KEY_WORKER are; a key worker's longer history is via Reports.
 */
export function isHistoryWindowed(role: Role): boolean {
  return role === 'STAFF' || role === 'KEY_WORKER';
}
