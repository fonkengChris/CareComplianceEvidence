import type { StaffPerformance } from '@care/shared';
import { api } from './api';

/** Typed helper for the MANAGER-only staff performance metrics (`GET /api/staff-performance`). */
export async function fetchStaffPerformance(
  from: string,
  to: string,
  homeId?: string,
): Promise<StaffPerformance> {
  const params = new URLSearchParams({ from, to });
  if (homeId) params.set('homeId', homeId);
  const { data } = await api.get<StaffPerformance>(`/api/staff-performance?${params}`);
  return data;
}
