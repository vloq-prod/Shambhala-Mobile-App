import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';
import type { StageKey, StageStatus } from '@/lib/projects-api';

// Home dashboard for one booking: GET /furnixcrm-mobile-app/client/projects/:leadId/dashboard.

const PROJECTS_PATH = '/furnixcrm-mobile-app/client/projects';

export interface DashboardStage {
  key: StageKey;
  name: string;
  status: StageStatus;
  description: string;
  /** Step inside the stage, e.g. "Design approval" or "Dispatch planning". */
  sub_step: string | null;
  started_at: string | null;
  /** Date-only (YYYY-MM-DD): the latest approved expected date. */
  expected_date: string | null;
}

export interface NextStage {
  key: StageKey;
  name: string;
  status: StageStatus;
  expected_date: string | null;
}

export interface TeamMember {
  role: 'Designer' | 'Site Supervisor';
  name: string;
  phone: string | null;
}

/** A payment received against the booking. */
export interface PaymentReceipt {
  id: number;
  date: string;
  amount: number;
  /** What the payment was for, e.g. "Booking amount". */
  label: string;
}

export interface DashboardPayments {
  booking_value: number;
  paid: number;
  remaining: number;
  /** Newest first. */
  receipts: PaymentReceipt[];
}

export interface DashboardData {
  project: { id: number; lead_code: string; name: string; site_address: string | null };
  milestones_completed: number;
  milestones_total: number;
  completed: boolean;
  completed_at: string | null;
  current: DashboardStage | null;
  next: NextStage | null;
  /** Estimated ready date, from Production until dispatch (YYYY-MM-DD). */
  erd: string | null;
  prepare: { title: string; points: string[] } | null;
  team: TeamMember[];
  payments: DashboardPayments;
}

export function useProjectDashboard(leadId: number | undefined, enabled = true) {
  return useQuery({
    queryKey: ['client-project-dashboard', leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<DashboardData>(`${PROJECTS_PATH}/${leadId}/dashboard`);
      return data;
    },
    enabled: enabled && leadId !== undefined,
    staleTime: 60_000,
  });
}
