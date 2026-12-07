import type { WeekCoverage } from '@care/shared';
import { cn } from '@/lib/utils';

/**
 * Donut pie splitting a service user's planned week into three backend-computed slices:
 * green = covered (recorded as completed), orange = recorded but not completed (refused,
 * missed, cancelled…), red = not recorded yet. Slice sizes are a pure display of the server's
 * minutes (CLAUDE.md: the frontend displays, never derives). Same masked conic-gradient
 * technique as ComplianceRing so it matches visually in light + dark.
 */

export const COVERAGE_COLORS = {
  covered: 'var(--success)',
  notCompleted: 'var(--coverage-partial)',
  unrecorded: 'var(--destructive)',
} as const;

const THICKNESS = 11;

export default function CoveragePie({
  coverage,
  className,
}: {
  coverage: WeekCoverage;
  className?: string;
}) {
  const { coveredMinutes, notCompletedMinutes, unrecordedMinutes, coveredPct } = coverage;
  const total = coveredMinutes + notCompletedMinutes + unrecordedMinutes;
  const a = total > 0 ? (coveredMinutes / total) * 100 : 0;
  const b = total > 0 ? a + (notCompletedMinutes / total) * 100 : 0;
  const background =
    total > 0
      ? `conic-gradient(${COVERAGE_COLORS.covered} 0 ${a}%, ${COVERAGE_COLORS.notCompleted} ${a}% ${b}%, ${COVERAGE_COLORS.unrecorded} ${b}% 100%)`
      : 'var(--ring-track)';
  const hole = `radial-gradient(farthest-side, transparent calc(100% - ${THICKNESS}px), #000 calc(100% - ${THICKNESS}px))`;
  const h = (m: number) => `${(m / 60).toFixed(1)}h`;

  return (
    <div
      role="img"
      aria-label={`Coverage: ${h(coveredMinutes)} completed, ${h(notCompletedMinutes)} recorded not completed, ${h(unrecordedMinutes)} not recorded`}
      className={cn('relative grid size-28 shrink-0 place-items-center', className)}
    >
      <div
        aria-hidden
        className="absolute inset-0 rounded-full"
        style={{ background, WebkitMask: hole, mask: hole }}
      />
      <span className="relative font-display text-2xl font-semibold leading-none tabular-nums">
        {coveredPct}
        <span className="align-top text-xs font-medium text-muted-foreground">%</span>
      </span>
    </div>
  );
}

/** Compact key for the three slices, with each slice's hours. */
export function CoverageLegend({ coverage }: { coverage: WeekCoverage }) {
  const items = [
    { label: 'Completed', color: COVERAGE_COLORS.covered, minutes: coverage.coveredMinutes },
    {
      label: 'Recorded, not completed',
      color: COVERAGE_COLORS.notCompleted,
      minutes: coverage.notCompletedMinutes,
    },
    {
      label: 'Not recorded',
      color: COVERAGE_COLORS.unrecorded,
      minutes: coverage.unrecordedMinutes,
    },
  ];
  return (
    <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full" style={{ background: i.color }} />
          <span>{i.label}</span>
          <span className="ml-auto tabular-nums text-foreground">
            {(i.minutes / 60).toFixed(1)}h
          </span>
        </li>
      ))}
    </ul>
  );
}
