import type { StaffPerformanceWeek } from '@care/shared';
import { useState } from 'react';

/**
 * Weekly trend for one staff member: % of required activity records filled and % of due house
 * checks completed, on one shared 0–100% axis. Values come straight from the server (the client
 * only draws them). A week with nothing required leaves a gap in that line rather than a fake
 * zero. Hovering (or focusing) a week shows both values with their counts.
 */

export const SERIES = [
  { key: 'records', label: 'Records filled', color: 'var(--series-records)' },
  { key: 'checks', label: 'Checks completed', color: 'var(--series-checks)' },
] as const;

const W = 640;
const H = 220;
const PAD = { top: 12, right: 16, bottom: 28, left: 40 };

export function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export default function StaffTrendChart({
  weeks,
  staffName,
}: {
  weeks: StaffPerformanceWeek[];
  staffName: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const step = weeks.length > 1 ? innerW / (weeks.length - 1) : 0;
  const x = (i: number) => PAD.left + (weeks.length > 1 ? i * step : innerW / 2);
  const y = (pct: number) => PAD.top + innerH - (pct / 100) * innerH;
  const labelEvery = Math.max(1, Math.ceil(weeks.length / 8));

  /** Path segments, broken wherever a week has no value. */
  function path(key: 'records' | 'checks'): string {
    let d = '';
    let pen = false;
    weeks.forEach((w, i) => {
      const pct = w[key].pct;
      if (pct === null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(pct).toFixed(1)}`;
      pen = true;
    });
    return d;
  }

  const active = hover !== null ? weeks[hover] : null;
  const fmt = (r: StaffPerformanceWeek['records']) =>
    r.pct === null ? 'nothing required' : `${r.pct}% (${r.done}/${r.required})`;

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">Weekly trend — {staffName}</span>
        <ul className="flex gap-4 text-xs text-muted-foreground" aria-label="Legend">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span aria-hidden className="h-0.5 w-4 rounded" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
        </ul>
      </figcaption>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          role="img"
          aria-label={`Weekly records filled and checks completed for ${staffName}`}
          onMouseLeave={() => setHover(null)}
        >
          {[0, 50, 100].map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--border)"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                fontSize={11}
                fill="var(--muted-foreground)"
              >
                {t}%
              </text>
            </g>
          ))}
          {weeks.map((w, i) =>
            i % labelEvery === 0 ? (
              <text
                key={w.weekCommencing}
                x={x(i)}
                y={H - 8}
                textAnchor="middle"
                fontSize={11}
                fill="var(--muted-foreground)"
              >
                {shortDate(w.weekCommencing)}
              </text>
            ) : null,
          )}

          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke="var(--muted-foreground)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}

          {SERIES.map((s) => (
            <g key={s.key}>
              <path
                d={path(s.key)}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {weeks.map((w, i) => {
                const pct = w[s.key].pct;
                return pct === null ? null : (
                  <circle
                    key={w.weekCommencing}
                    cx={x(i)}
                    cy={y(pct)}
                    r={hover === i ? 5 : 4}
                    fill={s.color}
                    stroke="var(--card)"
                    strokeWidth={2}
                  />
                );
              })}
            </g>
          ))}

          {/* Hit targets: one full-height column per week. */}
          {weeks.map((w, i) => (
            <rect
              key={w.weekCommencing}
              x={x(i) - Math.max(step, 24) / 2}
              y={PAD.top}
              width={Math.max(step, 24)}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          ))}
        </svg>

        {active && hover !== null && (
          <div
            role="tooltip"
            className="pointer-events-none absolute top-0 z-10 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
            style={{
              left: `${(x(hover) / W) * 100}%`,
              transform: `translateX(${hover > weeks.length / 2 ? '-105%' : '5%'})`,
            }}
          >
            <p className="mb-1 font-medium">Week of {shortDate(active.weekCommencing)}</p>
            {SERIES.map((s) => (
              <p key={s.key} className="flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden className="size-2 rounded-full" style={{ background: s.color }} />
                {s.label}: <span className="tabular-nums">{fmt(active[s.key])}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
