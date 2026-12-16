import {
  type Outcome,
  type PerformanceRatio,
  type Role,
  type StaffPerformance,
  type StaffPerformanceRow,
  WEEKDAYS,
  type Weekday,
  addDays,
  londonNow,
  occurrenceStatus,
  occurrencesBetween,
  weekdayOf,
} from '@care/shared';
import { type TemplateRow, firstDueDate } from './check-occurrence';

/**
 * Pure core of the staff performance metrics — no DB, so it is unit tested directly (and stays
 * clear of tests that mock the service). See `staff-performance.ts` in @care/shared for the
 * attribution rules: shift → home → (service users' planned lines, house-check occurrences)
 * on every London date the shift covered. When two staff share a home-day, both are
 * accountable for the same lines and checks.
 */

export type PerfStaff = { id: string; name: string; role: Role };
export type PerfShift = {
  staffId: string;
  homeId: string;
  startedAt: Date;
  endedAt: Date | null;
  expiresAt: Date;
};
export type PerfLine = {
  homeId: string;
  weekCommencing: string;
  day: Weekday;
  activityTypeId: string | null;
  outcome: Outcome | null;
};
export type PerfSubmission = { templateId: string; homeId: string; dueDate: string; late: boolean };

export type PerformanceInput = {
  from: string;
  /** Effective end (already capped at yesterday by the caller). */
  to: string;
  homeId: string | null;
  staff: PerfStaff[];
  shifts: PerfShift[];
  lines: PerfLine[];
  templates: TemplateRow[];
  submissions: PerfSubmission[];
  now?: Date;
};

type Tally = { required: number; done: number };

/** done ÷ required as a percentage to one decimal place; null when nothing was required. */
export function ratio({ required, done }: Tally): PerformanceRatio {
  return { required, done, pct: required === 0 ? null : Math.round((done / required) * 1000) / 10 };
}

/** Monday of the week containing `date`. */
export function mondayOf(date: string): string {
  return addDays(date, -WEEKDAYS.indexOf(weekdayOf(date)));
}

/** Every Monday from the week of `from` to the week of `to`; empty if `from` > `to`. */
export function weeksBetween(from: string, to: string): string[] {
  if (from > to) return [];
  const weeks: string[] = [];
  for (let w = mondayOf(from); w <= to; w = addDays(w, 7)) weeks.push(w);
  return weeks;
}

/**
 * The London dates a shift covered: from its start to when it ended (or expired, whichever came
 * first; `now` for one still running). An overnight shift covers both dates.
 */
export function shiftDates(shift: PerfShift, now: Date = new Date()): string[] {
  const cap = shift.expiresAt < now ? shift.expiresAt : now;
  const end = shift.endedAt && shift.endedAt < cap ? shift.endedAt : cap;
  const first = londonNow(shift.startedAt).date;
  const last = end < shift.startedAt ? first : londonNow(end).date;
  const dates: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) dates.push(d);
  return dates;
}

export function buildStaffPerformance(input: PerformanceInput): StaffPerformance {
  const { from, to, homeId, now = new Date() } = input;
  const weeks = weeksBetween(from, to);
  const inRange = (d: string) => d >= from && d <= to;

  // Per (home, date): planned lines required/recorded.
  const lineTally = new Map<string, Tally>();
  for (const line of input.lines) {
    const planned = line.activityTypeId !== null || line.outcome !== null;
    if (!planned) continue;
    const date = addDays(line.weekCommencing, WEEKDAYS.indexOf(line.day));
    if (!inRange(date)) continue;
    const k = `${line.homeId}:${date}`;
    const t = lineTally.get(k) ?? { required: 0, done: 0 };
    t.required += 1;
    if (line.outcome !== null) t.done += 1;
    lineTally.set(k, t);
  }

  // Per (home, date): closed check occurrences due / completed. Still-open ones are skipped.
  const submitted = new Map(
    input.submissions.map((s) => [`${s.homeId}:${s.templateId}:${s.dueDate}`, s]),
  );
  const homes = new Set(input.shifts.map((s) => s.homeId));
  const checkTally = new Map<string, Tally>();
  for (const template of input.templates.filter((t) => t.active)) {
    const start = firstDueDate(template) > from ? firstDueDate(template) : from;
    for (const date of occurrencesBetween(template, start, to)) {
      for (const home of homes) {
        const sub = submitted.get(`${home}:${template.id}:${date}`);
        const status = occurrenceStatus(template, date, sub ?? null, now);
        if (status !== 'DONE' && status !== 'LATE' && status !== 'MISSED') continue;
        const k = `${home}:${date}`;
        const t = checkTally.get(k) ?? { required: 0, done: 0 };
        t.required += 1;
        if (status !== 'MISSED') t.done += 1;
        checkTally.set(k, t);
      }
    }
  }

  // Per staff: distinct (home, date) shift-days in range.
  const shiftDays = new Map<string, Set<string>>();
  for (const shift of input.shifts) {
    if (homeId !== null && shift.homeId !== homeId) continue;
    const set = shiftDays.get(shift.staffId) ?? new Set<string>();
    for (const d of shiftDates(shift, now)) if (inRange(d)) set.add(`${shift.homeId}:${d}`);
    shiftDays.set(shift.staffId, set);
  }

  const rows: StaffPerformanceRow[] = [];
  for (const person of input.staff) {
    const days = shiftDays.get(person.id);
    if (!days || days.size === 0) continue;
    const total = { records: { required: 0, done: 0 }, checks: { required: 0, done: 0 } };
    const byWeek = new Map(
      weeks.map((w) => [
        w,
        { records: { required: 0, done: 0 }, checks: { required: 0, done: 0 } },
      ]),
    );
    for (const k of days) {
      const week = byWeek.get(mondayOf(k.slice(-10)))!;
      for (const [name, tally] of [
        ['records', lineTally],
        ['checks', checkTally],
      ] as const) {
        const t = tally.get(k);
        if (!t) continue;
        total[name].required += t.required;
        total[name].done += t.done;
        week[name].required += t.required;
        week[name].done += t.done;
      }
    }
    rows.push({
      staffId: person.id,
      staffName: person.name,
      role: person.role,
      shiftDays: days.size,
      records: ratio(total.records),
      checks: ratio(total.checks),
      weekly: weeks.map((w) => {
        const t = byWeek.get(w)!;
        return { weekCommencing: w, records: ratio(t.records), checks: ratio(t.checks) };
      }),
    });
  }
  rows.sort((a, b) => a.staffName.localeCompare(b.staffName));
  return { from, to, homeId, weeks, rows };
}
