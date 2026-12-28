import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';

// Counts behind the web CRM sidebar (VLOQ-CRM-FRONTEND/src/components/nav-main.tsx,
// app-sidebar.tsx): lead stats per stage, miscellaneous status counts, and
// active client complaints.

export interface LeadStats {
  total_overall_leads: number;
  total_lead_pool: number;
  total_my_tasks: number;
  total_open_leads: number;
  total_draft_leads: number;
  total_initial_site_measurement_leads: number;
  total_designing_stage_leads: number;
  total_booking_stage_leads: number;
  total_final_measurement_leads: number;
  total_client_documentation_leads: number;
  total_client_approval_leads: number;
  total_tech_check_leads: number;
  total_order_login_leads: number;
  total_production_stage_leads: number;
  total_ready_to_dispatch_leads: number;
  total_site_readiness_stage_leads: number;
  total_dispatch_planning_stage_leads: number;
  total_dispatch_stage_leads: number;
  total_under_installation_stage_leads: number;
  total_final_handover_stage_leads: number;
  total_project_completed_stage_leads: number;
  total_servicing_stage_leads: number;
}

export type LeadStatKey = keyof LeadStats;

export interface MiscStatusCounts {
  awaiting_approval: number;
  misc_approved: number;
  under_process: number;
  rtd: number;
  dispatch_scheduled: number;
  dispatched: number;
  resolved: number;
  rejected: number;
  total: number;
}

const opts = { staleTime: 60_000 } as const;

export function useLeadStats(vendorId?: number, userId?: number, franchiseId?: number) {
  return useQuery({
    queryKey: ['staff-modules', 'lead-stats', vendorId, userId, franchiseId ?? null],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: LeadStats }>(
        `/leads/stats/count/vendor/${vendorId}`,
        {
          params: {
            ...(userId ? { userId } : {}),
            ...(franchiseId
              ? { franchise_id: franchiseId, online_lead_franchise_id: franchiseId }
              : {}),
          },
        },
      );
      return data.data;
    },
    enabled: !!vendorId,
    ...opts,
  });
}

export function useMiscStatusCounts(
  vendorId: number | undefined,
  userType: string,
  userId: number | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['staff-modules', 'misc', vendorId, userType, userId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: MiscStatusCounts }>(
        `/miscellaneous-master/vendor/${vendorId}/status-counts`,
        { params: { user_type: userType, ...(userId ? { user_id: userId } : {}) } },
      );
      return data.data;
    },
    enabled: !!vendorId && enabled,
    ...opts,
  });
}

const FINISHED = ['CLOSED', 'REJECTED', 'CANCELLED'];

export function useActiveComplaintsCount(vendorId: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['staff-modules', 'complaints', vendorId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: { status_counts?: Record<string, number> } }>(
        `/client-complaints/vendor/${vendorId}/complaints`,
        { params: { page: 1, limit: 1 } },
      );
      const counts = data.data?.status_counts ?? {};
      return Object.entries(counts).reduce(
        (sum, [status, n]) => (FINISHED.includes(status) ? sum : sum + (n ?? 0)),
        0,
      );
    },
    enabled: !!vendorId && enabled,
    ...opts,
  });
}
