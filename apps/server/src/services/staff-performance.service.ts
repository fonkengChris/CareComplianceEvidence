import { type StaffPerformance, addDays, londonNow } from '@care/shared';
import { and, between, eq, gte, inArray, isNotNull, lte, sql } from 'drizzle-orm';
import { db } from '../db';
import {
  checkSubmissions,
  checkTemplates,
  dayEntries,
  serviceUsers,
  shiftSessions,
  users,
  weekPlans,
} from '../db/schema';
import { buildStaffPerformance } from './staff-performance';

/**
 * Staff performance service — the DB layer for the manager metrics page. It loads the shifts
 * overlapping the range, the planned lines of service users living at those homes, and the
 * house-check templates/submissions, then hands them to the pure `buildStaffPerformance`.
 * Only finished days count, so the range end is capped at yesterday (Europe/London).
 */
export async function getStaffPerformance(
  from: string,
  requestedTo: string,
  homeId: string | null,
  now: Date = new Date(),
): Promise<StaffPerformance> {
  const yesterday = addDays(londonNow(now).date, -1);
  const to = requestedTo < yesterday ? requestedTo : yesterday;
  if (from > to)
    return buildStaffPerformance({
      from,
      to,
      homeId,
      staff: [],
      shifts: [],
      lines: [],
      templates: [],
      submissions: [],
      now,
    });

  // Generous UTC bounds (a day either side); the pure core clips to London dates exactly.
  const lower = new Date(`${addDays(from, -1)}T00:00:00Z`);
  const upper = new Date(`${addDays(to, 2)}T00:00:00Z`);
  const shifts = await db
    .select({
      staffId: shiftSessions.staffId,
      homeId: shiftSessions.homeId,
      startedAt: shiftSessions.startedAt,
      endedAt: shiftSessions.endedAt,
      expiresAt: shiftSessions.expiresAt,
    })
    .from(shiftSessions)
    .where(
      and(
        lte(shiftSessions.startedAt, upper),
        // A raw sql`` expression has no column to serialise through, and drizzle's postgres-js
        // driver passes timestamp params through untouched — so send an ISO string, not a Date.
        gte(
          sql`coalesce(${shiftSessions.endedAt}, ${shiftSessions.expiresAt})`,
          lower.toISOString(),
        ),
        homeId ? eq(shiftSessions.homeId, homeId) : undefined,
      ),
    );
  if (shifts.length === 0) {
    return buildStaffPerformance({
      from,
      to,
      homeId,
      staff: [],
      shifts: [],
      lines: [],
      templates: [],
      submissions: [],
      now,
    });
  }

  const staffIds = [...new Set(shifts.map((s) => s.staffId))];
  const homeIds = [...new Set(shifts.map((s) => s.homeId))];
  const [staff, lines, templates, submissions] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, role: users.role })
      .from(users)
      .where(inArray(users.id, staffIds)),
    db
      .select({
        homeId: serviceUsers.homeId,
        weekCommencing: weekPlans.weekCommencing,
        day: dayEntries.day,
        activityTypeId: dayEntries.activityTypeId,
        outcome: dayEntries.outcome,
      })
      .from(dayEntries)
      .innerJoin(weekPlans, eq(dayEntries.weekPlanId, weekPlans.id))
      .innerJoin(serviceUsers, eq(weekPlans.serviceUserId, serviceUsers.id))
      .where(
        and(
          isNotNull(serviceUsers.homeId),
          inArray(serviceUsers.homeId, homeIds),
          between(weekPlans.weekCommencing, addDays(from, -6), to),
        ),
      ),
    db.select().from(checkTemplates),
    db
      .select({
        templateId: checkSubmissions.templateId,
        homeId: checkSubmissions.homeId,
        dueDate: checkSubmissions.dueDate,
        late: checkSubmissions.late,
      })
      .from(checkSubmissions)
      .where(
        and(inArray(checkSubmissions.homeId, homeIds), between(checkSubmissions.dueDate, from, to)),
      ),
  ]);

  return buildStaffPerformance({
    from,
    to,
    homeId,
    staff,
    shifts,
    lines: lines.map((l) => ({ ...l, homeId: l.homeId! })),
    templates,
    submissions,
    now,
  });
}
