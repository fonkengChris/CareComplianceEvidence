import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { mockApi } from '../lib/test-utils';
import StaffPerformancePage from './StaffPerformancePage';

/**
 * Component tests for the manager staff performance page: the table renders server-computed
 * percentages (with "—" when nothing was required), the trend chart follows the selected row,
 * and the home filter is sent to the API.
 */

const HOME = '33333333-3333-4333-8333-333333333333';
const week = (weekCommencing: string, rec: number | null, chk: number | null) => ({
  weekCommencing,
  records: { required: rec === null ? 0 : 10, done: rec === null ? 0 : rec / 10, pct: rec },
  checks: { required: chk === null ? 0 : 4, done: chk === null ? 0 : 2, pct: chk },
});

const payload = {
  from: '2026-11-23',
  to: '2026-12-15',
  homeId: null,
  weeks: ['2026-11-23', '2026-11-30'],
  rows: [
    {
      staffId: '11111111-1111-4111-8111-111111111111',
      staffName: 'Ann Able',
      role: 'STAFF',
      shiftDays: 6,
      records: { required: 20, done: 15, pct: 75 },
      checks: { required: 0, done: 0, pct: null },
      weekly: [week('2026-11-23', 70, null), week('2026-11-30', 80, null)],
    },
    {
      staffId: '22222222-2222-4222-8222-222222222222',
      staffName: 'Ben Bold',
      role: 'KEY_WORKER',
      shiftDays: 2,
      records: { required: 4, done: 4, pct: 100 },
      checks: { required: 4, done: 2, pct: 50 },
      weekly: [week('2026-11-23', 100, 50), week('2026-11-30', null, null)],
    },
  ],
};

const requested: string[] = [];

beforeEach(() => {
  requested.length = 0;
  mockApi(async (url) => {
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    if (url.startsWith('/api/staff-performance')) {
      requested.push(url);
      return json(payload);
    }
    if (url.startsWith('/api/homes')) return json([{ id: HOME, name: 'Riverside' }]);
    return new Response(null, { status: 404 });
  });
});
afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <StaffPerformancePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('StaffPerformancePage', () => {
  it('shows each staff member with their records and checks percentages', async () => {
    renderPage();
    const table = within(await screen.findByRole('table'));
    expect(table.getByText('Ann Able')).toBeDefined();
    expect(table.getByText('75%')).toBeDefined();
    expect(table.getByText('(15/20)')).toBeDefined();
    expect(table.getByText('—')).toBeDefined(); // Ann had no checks due
    expect(table.getByText('Key worker')).toBeDefined();
    expect(table.getByText('50%')).toBeDefined();
  });

  it('charts the first staff member, then whoever is selected', async () => {
    renderPage();
    expect(await screen.findByText('Weekly trend — Ann Able')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Show trend for Ben Bold' }));
    expect(screen.getByText('Weekly trend — Ben Bold')).toBeDefined();
    expect(screen.getByRole('img', { name: /for Ben Bold/ })).toBeDefined();
  });

  it('sends the selected home to the API', async () => {
    renderPage();
    await screen.findByRole('table');
    await screen.findByRole('option', { name: 'Riverside' });
    fireEvent.change(screen.getByLabelText('Home'), { target: { value: HOME } });
    await waitFor(() => {
      expect(requested.some((u) => u.includes(`homeId=${HOME}`))).toBe(true);
    });
  });
});
