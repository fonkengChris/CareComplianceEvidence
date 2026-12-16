import type { PerformanceRatio } from '@care/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import StaffTrendChart, { shortDate } from '../components/StaffTrendChart';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Select } from '../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { fetchHomes } from '../lib/homes';
import { ROLE_LABELS } from '../lib/roles';
import { fetchStaffPerformance } from '../lib/staff-performance';
import { currentWeekCommencing, shiftWeek } from '../lib/week';

/**
 * Manager-only staff performance metrics. For each staff member with shifts in the period: the
 * share of required activity records they filled and of house checks completed, attributed
 * through shift → home (service users living there, checks due there) on each day they were on
 * shift. All figures are computed server-side; this page only displays them. A table of every
 * staff member, plus a weekly trend chart for the selected one.
 */

const PRESETS = [
  { key: '4w', label: 'Last 4 weeks', weeks: 4 },
  { key: '12w', label: 'Last 12 weeks', weeks: 12 },
  { key: '26w', label: 'Last 6 months', weeks: 26 },
] as const;
type PresetKey = (typeof PRESETS)[number]['key'];

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function rangeFor(weeks: number) {
  return { from: shiftWeek(currentWeekCommencing(), -7 * (weeks - 1)), to: today() };
}

function Ratio({ value }: { value: PerformanceRatio }) {
  if (value.pct === null) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <span className="tabular-nums">
      <span className="font-medium">{value.pct}%</span>{' '}
      <span className="text-xs text-muted-foreground">
        ({value.done}/{value.required})
      </span>
    </span>
  );
}

export default function StaffPerformancePage() {
  const [preset, setPreset] = useState<PresetKey | null>('4w');
  const [range, setRange] = useState(() => rangeFor(4));
  const [homeId, setHomeId] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  const homes = useQuery({ queryKey: ['homes', 'active'], queryFn: () => fetchHomes('active') });
  const { data, isLoading, isError } = useQuery({
    queryKey: ['staff-performance', range.from, range.to, homeId],
    queryFn: () => fetchStaffPerformance(range.from, range.to, homeId || undefined),
    enabled: range.from !== '' && range.to !== '' && range.from <= range.to,
  });

  const rows = data?.rows ?? [];
  const current = rows.find((r) => r.staffId === selected) ?? rows[0];

  function setCustom(part: Partial<{ from: string; to: string }>) {
    setPreset(null);
    setRange((r) => ({ ...r, ...part }));
  }

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Staff performance</h1>
        <p className="text-sm text-muted-foreground">
          For each day a staff member was on shift at a home: how many of the planned activity
          records for that home&apos;s service users were filled in, and how many house checks due
          there were completed. Only finished days count.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Periods">
            {PRESETS.map((p) => (
              <Button
                key={p.key}
                type="button"
                size="sm"
                variant={preset === p.key ? 'default' : 'outline'}
                aria-pressed={preset === p.key}
                onClick={() => {
                  setPreset(p.key);
                  setRange(rangeFor(p.weeks));
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                From
              </span>
              <input
                type="date"
                value={range.from}
                max={range.to}
                onChange={(e) => setCustom({ from: e.target.value })}
                className="rounded-md border border-input bg-background px-3 py-1.5 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                To
              </span>
              <input
                type="date"
                value={range.to}
                min={range.from}
                onChange={(e) => setCustom({ to: e.target.value })}
                className="rounded-md border border-input bg-background px-3 py-1.5 text-sm"
              />
            </label>
            <label className="flex min-w-44 flex-col gap-1 text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Home
              </span>
              <Select value={homeId} onChange={(e) => setHomeId(e.target.value)}>
                <option value="">All homes</option>
                {(homes.data ?? []).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            </label>
            {data && data.from <= data.to && (
              <p className="text-sm text-muted-foreground">
                {shortDate(data.from)} – {shortDate(data.to)}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {isLoading && (
        <p role="status" className="text-muted-foreground">
          Loading…
        </p>
      )}
      {isError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          Could not load staff performance.
        </p>
      )}

      {data && rows.length === 0 && (
        <Card>
          <CardContent className="p-10 text-center text-muted-foreground">
            No shifts recorded in this period.
          </CardContent>
        </Card>
      )}

      {current && data && (
        <Card>
          <CardContent className="p-4">
            <StaffTrendChart weeks={current.weekly} staffName={current.staffName} />
          </CardContent>
        </Card>
      )}

      {rows.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Staff member</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Shift days</TableHead>
                  <TableHead>Records filled</TableHead>
                  <TableHead>Checks completed</TableHead>
                  <TableHead className="text-right">Trend</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const isCurrent = r.staffId === current?.staffId;
                  return (
                    <TableRow key={r.staffId} data-state={isCurrent ? 'selected' : undefined}>
                      <TableCell className="font-medium">{r.staffName}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{ROLE_LABELS[r.role]}</Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.shiftDays}</TableCell>
                      <TableCell>
                        <Ratio value={r.records} />
                      </TableCell>
                      <TableCell>
                        <Ratio value={r.checks} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={isCurrent ? 'default' : 'outline'}
                          aria-pressed={isCurrent}
                          aria-label={`Show trend for ${r.staffName}`}
                          onClick={() => setSelected(r.staffId)}
                        >
                          Trend
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
