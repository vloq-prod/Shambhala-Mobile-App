import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';
import type { StageKey, StageStatus, TrackerStage } from '@/lib/projects-api';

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
  role: 'Sales Executive' | 'Designer' | 'Site Supervisor' | 'Architect';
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
  booking_approved?: boolean;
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
  /** Actual ready date, once Production completes (YYYY-MM-DD). */
  actual_ready_date?: string | null;
  prepare: { title: string; points: string[] } | null;
  team: TeamMember[];
  payments: DashboardPayments;
}

export interface MilestoneReceipt {
  id: StageKey;
  label: string;
  date: string | null;
  percent: number;
}

const PAYMENT_MILESTONES: { key: StageKey; label: string; percent: number }[] = [
  { key: 'BOOKING', label: 'Booking done', percent: 10 },
  { key: 'PRODUCTION', label: 'Production payment', percent: 60 },
  { key: 'READY_TO_DISPATCH', label: 'Ready to dispatch', percent: 30 },
];

/**
 * Computes received payment percentages from stage progression:
 * Booking (COMPLETED) = 10%, Production (IN_PROGRESS/COMPLETED) = 60%, Ready to dispatch (COMPLETED) = 30%.
 */
export function computeMilestonePayments(
  stages?: TrackerStage[],
  isProductionStarted?: boolean,
  hasBookingPayment?: boolean,
) {
  if (!stages?.length) return null;
  const byKey = new Map(stages.map((s) => [s.key, s]));
  const received: MilestoneReceipt[] = [];
  let paidPct = 0;

  for (const m of PAYMENT_MILESTONES) {
    const stage = byKey.get(m.key);
    const isPaid =
      m.key === 'BOOKING'
        ? Boolean(hasBookingPayment || stage?.status === 'COMPLETED')
        : m.key === 'PRODUCTION'
          ? Boolean(isProductionStarted || stage?.status === 'COMPLETED')
          : stage?.status === 'COMPLETED';
    if (isPaid && stage) {
      paidPct += m.percent;
      received.push({
        id: m.key,
        label: m.label,
        date:
          m.key === 'PRODUCTION'
            ? stage.started_at ?? stage.completed_at
            : stage.completed_at ?? stage.started_at,
        percent: m.percent,
      });
    }
  }

  return {
    paidPct: Math.min(100, paidPct),
    remainingPct: Math.max(0, 100 - paidPct),
    /** Newest milestone first. */
    receipts: received.reverse(),
  };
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
    placeholderData: keepPreviousData,
  });
}
