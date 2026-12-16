import { z } from 'zod';
import { roleSchema } from './enums';

/**
 * Staff performance metrics (manager-only). There is no rota, so responsibility is derived:
 * a staff member is accountable for a home on every Europe/London date one of their shifts
 * there covered (a "shift-day"). On those shift-days:
 * - **records** — planned activity lines for service users living at that home; recorded =
 *   an `outcome` was set (the authoritative signal, CLAUDE.md).
 * - **checks** — house-check occurrences due at that home; completed = submitted (by anyone,
 *   late counts). Occurrences still open (can still be done) are left out until they close.
 * Only finished days (before today) count. Percentages are computed server-side; `pct` is null
 * when nothing was required.
 */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected an ISO date (YYYY-MM-DD)');

/** Longest range the endpoint accepts, in days. */
export const STAFF_PERFORMANCE_MAX_DAYS = 366;

export const staffPerformanceQuerySchema = z.object({
  from: isoDate,
  to: isoDate,
  homeId: z.string().uuid().optional(),
});
export type StaffPerformanceQuery = z.infer<typeof staffPerformanceQuerySchema>;

export const performanceRatioSchema = z.object({
  required: z.number().int().min(0),
  done: z.number().int().min(0),
  /** done ÷ required × 100, one decimal place; null when nothing was required. */
  pct: z.number().min(0).max(100).nullable(),
});
export type PerformanceRatio = z.infer<typeof performanceRatioSchema>;

export const staffPerformanceWeekSchema = z.object({
  /** Monday of the week (YYYY-MM-DD). */
  weekCommencing: isoDate,
  records: performanceRatioSchema,
  checks: performanceRatioSchema,
});
export type StaffPerformanceWeek = z.infer<typeof staffPerformanceWeekSchema>;

export const staffPerformanceRowSchema = z.object({
  staffId: z.string().uuid(),
  staffName: z.string(),
  role: roleSchema,
  /** Distinct (home, date) pairs the staff member was on shift for in the range. */
  shiftDays: z.number().int().min(0),
  records: performanceRatioSchema,
  checks: performanceRatioSchema,
  /** One entry per week in the response's `weeks`, in order — for the trend chart. */
  weekly: z.array(staffPerformanceWeekSchema),
});
export type StaffPerformanceRow = z.infer<typeof staffPerformanceRowSchema>;

export const staffPerformanceSchema = z.object({
  from: isoDate,
  /** The effective end: the requested `to`, capped at yesterday (only finished days count). */
  to: isoDate,
  homeId: z.string().uuid().nullable(),
  /** Mondays of every week the range touches, oldest first. */
  weeks: z.array(isoDate),
  /** Staff with at least one shift-day in range, by name. */
  rows: z.array(staffPerformanceRowSchema),
});
export type StaffPerformance = z.infer<typeof staffPerformanceSchema>;
