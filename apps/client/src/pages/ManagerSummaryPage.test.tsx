import type { Role } from '@care/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { setAccessToken } from '../lib/api';
import { mockApi as installApiMock } from '../lib/test-utils';
import ManagerSummaryPage from './ManagerSummaryPage';

/**
 * Summary component tests. The weekly summary loads from a mocked /api/summary (matched
 * regardless of the ?weekCommencing query, since the default week is computed at render).
 * Covers: a row with its backend-computed badge, a planless row, expanding to the per-service-
 * user breakdown, and the week picker triggering a new week.
 */

const settings = {
  id: 'settings-1',
  greenMin: 90,
  amberMin: 75,
  redOverPct: 110,
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
};

function makeSummary() {
  return {
    weekCommencing: '2026-08-03',
    settings,
    rows: [
      {
        serviceUser: {
          id: 'su-1',
          name: 'Ada Lovelace',
          contractedHours: 10,
          active: true,
          createdAt: '2026-08-01T00:00:00.000Z',
          updatedAt: '2026-08-01T00:00:00.000Z',
        },
        weekPlanId: 'plan-1',
        compliance: {
          deliveredMinutes: 600,
          contractedMinutes: 600,
          remainingMinutes: 0,
          deliveryPct: 100,
          status: 'ON_TRACK',
        },
        coverage: {
          coveredMinutes: 540,
          notCompletedMinutes: 60,
          unrecordedMinutes: 0,
          coveredPct: 90,
        },
        missedCount: 0,
        refusedCount: 0,
        reviewHintCount: 1,
        activityBreakdown: [
          {
            activityTypeId: 'act-1',
            activityName: 'Shopping',
            entryCount: 2,
            deliveredMinutes: 600,
          },
        ],
      },
      {
        serviceUser: {
          id: 'su-2',
          name: 'Bob Stone',
          contractedHours: 8,
          active: true,
          createdAt: '2026-08-01T00:00:00.000Z',
          updatedAt: '2026-08-01T00:00:00.000Z',
        },
        weekPlanId: null,
        compliance: null,
        coverage: null,
        missedCount: 0,
        refusedCount: 0,
        reviewHintCount: 0,
        activityBreakdown: [],
      },
    ],
  };
}

function mockApi(role: Role = 'MANAGER') {
  installApiMock(async (url) => {
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    if (url === '/api/auth/refresh') {
      return json({
        accessToken: 't',
        user: {
          id: 'me',
          name: 'Test User',
          email: 'test@example.com',
          role,
          active: true,
          createdAt: '2026-08-01T00:00:00.000Z',
          updatedAt: '2026-08-01T00:00:00.000Z',
        },
      });
    }
    if (url.startsWith('/api/summary')) return json(makeSummary());
    if (url.startsWith('/api/homes?') || url === '/api/homes')
      return json([
        {
          id: 'home-1',
          name: 'Oak House',
          active: true,
          createdAt: '2026-08-01T00:00:00.000Z',
          updatedAt: '2026-08-01T00:00:00.000Z',
        },
      ]);
    return new Response(null, { status: 404 });
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AuthProvider>
          <ManagerSummaryPage />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  setAccessToken(null);
  mockApi();
});
afterEach(() => {
  cleanup();
});

describe('ManagerSummaryPage', () => {
  it('renders a service user row with its backend-computed status badge', async () => {
    renderPage();
    // Name sits inside the expand toggle (with a ▸ prefix), so match loosely.
    expect(await screen.findByRole('button', { name: /Ada Lovelace/ })).toBeDefined();
    expect(screen.getByLabelText('Compliance status: On Track')).toBeDefined();
    expect(screen.getByText('100%')).toBeDefined(); // deliveryPct straight from the mock
    expect(screen.getByText('⚑ 1 to review')).toBeDefined();
  });

  it('shows a "No plan" row with a create link for a service user without a plan', async () => {
    renderPage();
    expect(await screen.findByText(/No plan/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Create plan' })).toBeDefined();
  });

  it('expands a row to reveal the per-service-user activity breakdown', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Ada Lovelace/ }));
    expect(await screen.findByText('Activity breakdown')).toBeDefined();
    expect(screen.getByText('Shopping')).toBeDefined();
    expect(screen.getByRole('link', { name: 'View plan' })).toBeDefined();
  });

  it('moves to another week with the picker', async () => {
    renderPage();
    const label = await screen.findByText(/^Week of /);
    const initial = label.textContent;
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => expect(screen.getByText(/^Week of /).textContent).not.toBe(initial));
  });

  it('lets a manager set up a work device from the dashboard', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Set up a work device/ }));
    const homeSelect = (await screen.findByLabelText('Home')) as HTMLSelectElement;
    await screen.findByRole('option', { name: 'Oak House' });
    const submit = screen.getByRole('button', { name: 'Make this a work device' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(homeSelect, { target: { value: 'home-1' } });
    fireEvent.change(screen.getByLabelText('Device name'), { target: { value: 'Office tablet' } });
    expect((submit as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole('link', { name: "that home's page" }).getAttribute('href')).toBe(
      '/homes/home-1',
    );
  });

  it('hides the work-device shortcut from non-managers', async () => {
    mockApi('AUDITOR');
    renderPage();
    await screen.findByRole('button', { name: /Ada Lovelace/ });
    expect(screen.queryByRole('button', { name: /Set up a work device/ })).toBeNull();
  });
});
