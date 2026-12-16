import { afterEach, describe, expect, it, mock } from 'bun:test';
import type { Request, Response } from 'express';
import type * as Service from '../services/staff-performance.service';

/** Controller tests stub the service — query validation and pass-through only. */

const serviceMock = {
  getStaffPerformance: mock<typeof Service.getStaffPerformance>(() =>
    Promise.resolve({ from: '2026-11-01', to: '2026-11-30', homeId: null, weeks: [], rows: [] }),
  ),
};
mock.module('../services/staff-performance.service', () => serviceMock);
const controller = await import('./staff-performance.controller');

function mockRes() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
}

async function call(query: Record<string, string>) {
  const res = mockRes();
  await controller.getStaffPerformance({ query } as unknown as Request, res as unknown as Response);
  return res;
}

afterEach(() => serviceMock.getStaffPerformance.mockClear());

describe('getStaffPerformance', () => {
  it('passes a valid range and optional home to the service', async () => {
    const home = '33333333-3333-4333-8333-333333333333';
    const res = await call({ from: '2026-11-01', to: '2026-11-30', homeId: home });
    expect(res.statusCode).toBe(200);
    expect(serviceMock.getStaffPerformance).toHaveBeenCalledWith('2026-11-01', '2026-11-30', home);
  });

  it('400s on missing or malformed dates, a reversed range, or more than a year', async () => {
    for (const q of <Record<string, string>[]>[
      { from: '2026-11-01' },
      { from: '01/11/2026', to: '2026-11-30' },
      { from: '2026-11-30', to: '2026-11-01' },
      { from: '2025-01-01', to: '2026-11-30' },
      { from: '2026-11-01', to: '2026-11-30', homeId: 'nope' },
    ]) {
      expect((await call(q)).statusCode).toBe(400);
    }
    expect(serviceMock.getStaffPerformance).not.toHaveBeenCalled();
  });
});
