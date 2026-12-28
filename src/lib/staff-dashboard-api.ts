import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';

// Super-admin dashboard data: the same /dashboard/admin/* endpoints the web
// dashboard uses (VLOQ-CRM-FRONTEND/src/api/dashboard/dashboard.api.ts).

const BASE = '/dashboard/admin';

export interface TotalRevenue {
  thisWeekArray: number[];
  thisMonthArray: number[];
  thisYearArray: number[];
  thisWeekTotal: number;
  thisMonthTotal: number;
  thisYearTotal: number;
  lastSixMonthsAvg: number;
  overall: number;
}

export interface FranchiseLeadCount {
  franchise_id: number;
  name: string;
  code: string;
  leads: number;
}

export interface FranchisePerformanceRow {
  franchise_id: number;
  name: string;
  leads: number;
  closures: number;
  revenue: number;
}

export interface AvgDaysPerStage {
  lead: number;
  project: number;
  production: number;
  installation: number;
}

export interface StageWiseCount {
  tag: string;
  type: string;
  count: number;
}

export interface DashboardLead {
  id: number;
  lead_code: string | null;
  name: string;
  franchise_name?: string | null;
  account_id: number | null;
  stage_tag: string | null;
  instance_id: number | null;
}

export interface OverdueItem {
  id: number;
  lead_code: string | null;
  name: string;
  franchise_name: string | null;
  stage_tag: string | null;
  instance_title: string | null;
  quantity_index: number | null;
  days_overdue: number;
  /** Installation: expected end. Production: expected ready date. */
  expected_end?: string;
  expected_ready_date?: string;
  client_required_date?: string;
}

export interface Franchise {
  id: number;
  franchise_name: string;
  franchise_code?: string;
}

async function get<T>(path: string, params: Record<string, unknown>) {
  const { data } = await apiClient.get<{ data: T }>(`${BASE}${path}`, { params });
  return data.data;
}

const scoped = (vendorId: number, franchiseId?: number) => ({
  vendor_id: vendorId,
  ...(franchiseId ? { franchise_id: franchiseId } : {}),
});

const opts = { staleTime: 60_000, placeholderData: keepPreviousData } as const;

export function useTotalRevenue(vendorId?: number, franchiseId?: number) {
  return useQuery({
    queryKey: ['sa-dashboard', 'revenue', vendorId, franchiseId ?? null],
    queryFn: () => get<TotalRevenue>('/total-revenue', scoped(vendorId!, franchiseId)),
    enabled: !!vendorId,
    ...opts,
  });
}

export function useCount(path: string, vendorId?: number) {
  return useQuery({
    queryKey: ['sa-dashboard', path, vendorId],
    queryFn: () => get<{ count: number }>(path, { vendor_id: vendorId }),
    enabled: !!vendorId,
    ...opts,
  });
}

export function useLeadsByFranchise(vendorId?: number) {
  return useQuery({
    queryKey: ['sa-dashboard', 'leads-by-franchise', vendorId],
    queryFn: () => get<FranchiseLeadCount[]>('/leads-by-franchise', { vendor_id: vendorId }),
    enabled: !!vendorId,
    ...opts,
  });
}

export function useFranchisePerformance(vendorId?: number) {
  return useQuery({
    queryKey: ['sa-dashboard', 'franchise-performance', vendorId],
    queryFn: () =>
      get<FranchisePerformanceRow[]>('/franchise-performance', { vendor_id: vendorId }),
    enabled: !!vendorId,
    ...opts,
  });
}

export function useAvgDaysPerStage(vendorId?: number, franchiseId?: number) {
  return useQuery({
    queryKey: ['sa-dashboard', 'avg-days', vendorId, franchiseId ?? null],
    queryFn: () => get<AvgDaysPerStage>('/avg-days-per-stage', scoped(vendorId!, franchiseId)),
    enabled: !!vendorId,
    ...opts,
  });
}

export function useStageWiseCounts(vendorId?: number, franchiseId?: number) {
  return useQuery({
    queryKey: ['sa-dashboard', 'stage-wise', vendorId, franchiseId ?? null],
    queryFn: () => get<StageWiseCount[]>('/stage-wise-counts', scoped(vendorId!, franchiseId)),
    enabled: !!vendorId,
    ...opts,
  });
}

export function useFranchiseLeads(vendorId?: number, franchiseId?: number) {
  return useQuery({
    queryKey: ['sa-dashboard', 'franchise-leads', vendorId, franchiseId ?? null],
    queryFn: () =>
      get<DashboardLead[]>('/franchise-leads', { vendor_id: vendorId, franchise_id: franchiseId }),
    enabled: !!vendorId && !!franchiseId,
  });
}

export function useStageLeads(vendorId?: number, tag?: string, franchiseId?: number) {
  return useQuery({
    queryKey: ['sa-dashboard', 'stage-leads', vendorId, tag ?? null, franchiseId ?? null],
    queryFn: () => get<DashboardLead[]>('/stage-leads', { ...scoped(vendorId!, franchiseId), tag }),
    enabled: !!vendorId && !!tag,
  });
}

export function useOverdueList(
  kind: 'installations' | 'production',
  vendorId?: number,
  enabled = true,
) {
  return useQuery({
    queryKey: ['sa-dashboard', 'overdue', kind, vendorId],
    queryFn: () => get<OverdueItem[]>(`/overdue-${kind}`, { vendor_id: vendorId }),
    enabled: !!vendorId && enabled,
  });
}

export function useFranchises(vendorId?: number) {
  return useQuery({
    queryKey: ['franchises', vendorId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: Franchise[] }>(`/franchises/vendor/${vendorId}`);
      return data?.data ?? [];
    },
    enabled: !!vendorId,
    staleTime: 10 * 60 * 1000,
  });
}

export const STAGE_LABEL: Record<string, string> = {
  'Type 1': 'Leads',
  'Type 2': 'ISM',
  'Type 3': 'Designing',
  'Type 4': 'Booking',
  'Type 5': 'FM',
  'Type 6': 'Client Docs',
  'Type 7': 'Approval',
  'Type 8': 'Tech Check',
  'Type 9': 'Order Login',
  'Type 10': 'Production',
  'Type 11': 'RTD',
  'Type 12': 'Site Ready',
  'Type 13': 'Dispatch Plan',
  'Type 14': 'Dispatch',
  'Type 15': 'Installation',
  'Type 16': 'Handover',
  'Type 17': 'Completed',
};

/** Which part of the pipeline a stage belongs to (matches the web sidebar). */
export function stageGroup(tag: string): 'Leads' | 'Project' | 'Production' | 'Execution' {
  const n = Number(tag.replace(/\D/g, ''));
  if (n <= 4) return 'Leads';
  if (n <= 7) return 'Project';
  if (n <= 11) return 'Production';
  return 'Execution';
}

export function formatRupees(v: number) {
  if (v >= 10_000_000) return `₹${(v / 10_000_000).toFixed(1)} Cr`;
  if (v >= 100_000) return `₹${(v / 100_000).toFixed(1)} L`;
  if (v >= 1_000) return `₹${(v / 1_000).toFixed(1)} K`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
}
