import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';
import CoveragePie, { CoverageLegend } from './CoveragePie';

/** Display-only: pins the accessible slice summary, centre value, and legend hours. */

afterEach(() => cleanup());

const coverage = {
  coveredMinutes: 120,
  notCompletedMinutes: 60,
  unrecordedMinutes: 30,
  coveredPct: 57,
};

describe('CoveragePie', () => {
  it('describes each slice in its accessible label and shows the covered %', () => {
    render(<CoveragePie coverage={coverage} />);
    expect(
      screen.getByRole('img', {
        name: 'Coverage: 2.0h completed, 1.0h recorded not completed, 0.5h not recorded',
      }),
    ).toBeDefined();
    expect(screen.getByText('57')).toBeDefined();
  });

  it('lists the three slices with hours in the legend', () => {
    render(<CoverageLegend coverage={coverage} />);
    expect(screen.getByText('Completed')).toBeDefined();
    expect(screen.getByText('Recorded, not completed')).toBeDefined();
    expect(screen.getByText('Not recorded')).toBeDefined();
    expect(screen.getByText('0.5h')).toBeDefined();
  });
});
