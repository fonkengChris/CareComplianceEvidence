import { describe, expect, it } from 'bun:test';
import type { TemplateRow } from './check-occurrence';
import {
  type PerfShift,
  buildStaffPerformance,
  ratio,
  shiftDates,
  weeksBetween,
} from './staff-performance';

/**
 * Pure tests (no DB) for staff performance attribution: shift → home → planned lines and
 * check occurrences on each London date the shift covered.
 */

const HOME = 'home-a';
const OTHER = 'home-b';
const now = new Date('2026-12-16T12:00:00Z'); // Wednesday

const at = (iso: string) => new Date(iso);
const shift = (staffId: string, homeId: string, start: string, end: string): PerfShift => ({
  staffId,
  homeId,
  startedAt: at(start),
  endedAt: at(end),
  expiresAt: new Date(at(start).getTime() + 12 * 3_600_000),
});

const daily: TemplateRow = {
  id: 'tpl-daily',
  name: 'Daily check',
  scheduleKind: 'DAILY',
  scheduleDays: [],
  dueByTime: null,
  definition: { sections: [] },
  version: 1,
  active: true,
  createdAt: at('2026-11-01T00:00:00Z'),
  updatedAt: at('2026-11-01T00:00:00Z'),
};

const staff = [
  { id: 'jo', name: 'Jo', role: 'STAFF' as const },
  { id: 'al', name: 'Al', role: 'STAFF' as const },
  { id: 'kim', name: 'Kim', role: 'STAFF' as const },
];

describe('helpers', () => {
  it('rounds percentages to one decimal and returns null when nothing was required', () => {
    expect(ratio({ required: 3, done: 2 })).toEqual({ required: 3, done: 2, pct: 66.7 });
    expect(ratio({ required: 0, done: 0 }).pct).toBeNull();
  });

  it('lists the Mondays a range touches', () => {
    expect(weeksBetween('2026-12-02', '2026-12-15')).toEqual([
      '2026-11-30',
      '2026-12-07',
      '2026-12-14',
    ]);
    expect(weeksBetween('2026-12-16', '2026-12-15')).toEqual([]);
  });

  it('counts both dates for an overnight shift and caps at expiry', () => {
    expect(
      shiftDates(shift('jo', HOME, '2026-12-08T20:00:00Z', '2026-12-09T08:00:00Z'), now),
    ).toEqual(['2026-12-08', '2026-12-09']);
    const forgotten = {
      ...shift('jo', HOME, '2026-12-08T09:00:00Z', '2026-12-08T09:00:00Z'),
      endedAt: null,
    };
    // Never ended — expiry (12h later, same day) bounds it, not `now`.
    expect(shiftDates(forgotten, now)).toEqual(['2026-12-08']);
  });
});

describe('buildStaffPerformance', () => {
  const base = {
    from: '2026-12-07',
    to: '2026-12-15',
    homeId: null,
    staff,
    templates: [daily],
    now,
  };
  // Week of 2026-12-07: Tue 08 has two planned lines (one recorded), Wed 09 one recorded line.
  const lines = [
    {
      homeId: HOME,
      weekCommencing: '2026-12-07',
      day: 'TUE' as const,
      activityTypeId: 'a',
      outcome: 'COMPLETED' as const,
    },
    {
      homeId: HOME,
      weekCommencing: '2026-12-07',
      day: 'TUE' as const,
      activityTypeId: 'a',
      outcome: null,
    },
    {
      homeId: HOME,
      weekCommencing: '2026-12-07',
      day: 'WED' as const,
      activityTypeId: 'a',
      outcome: 'REFUSED' as const,
    },
    // Blank line (no activity, nothing recorded) is not "required".
    {
      homeId: HOME,
      weekCommencing: '2026-12-07',
      day: 'TUE' as const,
      activityTypeId: null,
      outcome: null,
    },
    // Other home — never attributed to Jo.
    {
      homeId: OTHER,
      weekCommencing: '2026-12-07',
      day: 'TUE' as const,
      activityTypeId: 'a',
      outcome: null,
    },
  ];
  const submissions = [{ templateId: daily.id, homeId: HOME, dueDate: '2026-12-08', late: false }];

  it('attributes a home-day’s lines and checks to whoever was on shift there', () => {
    const result = buildStaffPerformance({
      ...base,
      shifts: [
        shift('jo', HOME, '2026-12-08T08:00:00Z', '2026-12-08T18:00:00Z'),
        shift('jo', HOME, '2026-12-09T08:00:00Z', '2026-12-09T18:00:00Z'),
        shift('al', HOME, '2026-12-08T08:00:00Z', '2026-12-08T18:00:00Z'),
      ],
      lines,
      submissions,
    });
    expect(result.rows.map((r) => r.staffName)).toEqual(['Al', 'Jo']); // Kim had no shifts
    const jo = result.rows.find((r) => r.staffId === 'jo')!;
    expect(jo.shiftDays).toBe(2);
    expect(jo.records).toEqual({ required: 3, done: 2, pct: 66.7 });
    // Daily check done on the 8th, missed on the 9th.
    expect(jo.checks).toEqual({ required: 2, done: 1, pct: 50 });
    const al = result.rows.find((r) => r.staffId === 'al')!;
    expect(al.records).toEqual({ required: 2, done: 1, pct: 50 });
    expect(al.checks).toEqual({ required: 1, done: 1, pct: 100 });
    expect(result.weeks).toEqual(['2026-12-07', '2026-12-14']);
    expect(jo.weekly[0].records.pct).toBe(66.7);
    expect(jo.weekly[1].records.pct).toBeNull();
  });

  it('narrows to one home when homeId is given', () => {
    const result = buildStaffPerformance({
      ...base,
      homeId: OTHER,
      shifts: [shift('jo', HOME, '2026-12-08T08:00:00Z', '2026-12-08T18:00:00Z')],
      lines,
      submissions,
    });
    expect(result.rows).toEqual([]);
  });

  it('skips check occurrences that are still open', () => {
    const weekly: TemplateRow = {
      ...daily,
      id: 'tpl-weekly',
      scheduleKind: 'WEEKLY',
      scheduleDays: ['MON'],
    };
    const result = buildStaffPerformance({
      ...base,
      templates: [weekly],
      to: '2026-12-15',
      shifts: [shift('jo', HOME, '2026-12-14T08:00:00Z', '2026-12-14T18:00:00Z')],
      lines: [],
      submissions: [],
    });
    // Monday 14th's weekly check is still open on Wed 16th (open until next Monday).
    expect(result.rows[0].checks).toEqual({ required: 0, done: 0, pct: null });
  });
});
