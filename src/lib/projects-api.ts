import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';
import { useAppSelector } from '@/store';

// Client-only endpoints from the backend's furnixcrm-mobile-app module.
const PROJECTS_PATH = '/furnixcrm-mobile-app/client/projects';

export type InstanceStatus = 'open' | 'onHold' | 'lostApproval' | 'lost';

export interface ClientProject {
  id: number;
  lead_code: string;
  name: string;
  site_address: string | null;
  vendor: { id: number; vendor_name: string } | null;
  stage: string | null;
  product_types: { id: number; type: string }[];
  instance_count: number;
}

export interface ProjectInstance {
  id: number;
  title: string;
  quantity_index: number;
  status: InstanceStatus;
  product_type: { id: number; type: string };
  product_structure: { id: number; type: string };
  stage: string | null;
}

export function useClientProjects() {
  const isClient = useAppSelector((state) => state.auth.accountType === 'client');
  return useQuery({
    queryKey: ['client-projects'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ projects: ClientProject[] }>(PROJECTS_PATH);
      return data.projects;
    },
    enabled: isClient,
  });
}

export function useProjectInstances(leadId: number | undefined) {
  return useQuery({
    queryKey: ['client-project-instances', leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ instances: ProjectInstance[] }>(
        `${PROJECTS_PATH}/${leadId}/instances`,
      );
      return data.instances;
    },
    enabled: leadId !== undefined,
  });
}

export interface TrackerDocument {
  id: number;
  name: string;
  kind: 'pdf' | 'image' | 'video' | 'other';
  uploaded_at: string;
  /** Signed link, valid for about an hour. */
  url: string;
}

export interface BookingConfirmation {
  confirmed_at: string | null;
  mrp_value: number | null;
  total_booking_value: number | null;
  advance_received: number | null;
  advance_received_at: string | null;
  documents: TrackerDocument[];
}

/** Client project tracker. Starts at Booking Confirmation; later milestones are added here. */
export interface ProjectTrackerData {
  booking: BookingConfirmation | null;
}

export function useProjectTracker(leadId: number | undefined, instanceId: number | undefined) {
  return useQuery({
    queryKey: ['client-project-tracker', leadId, instanceId],
    queryFn: async () => {
      const { data } = await apiClient.get<ProjectTrackerData>(
        `${PROJECTS_PATH}/${leadId}/instances/${instanceId}/tracker`,
      );
      return data;
    },
    enabled: leadId !== undefined && instanceId !== undefined,
    // Document links are signed for an hour; refetching on focus after this keeps them fresh.
    staleTime: 5 * 60_000,
  });
}

/** Heading for a project: its product types, e.g. "Kitchen & Wardrobe" or "Kitchen, Wardrobe +1 more". */
export function projectTitle(project: ClientProject | undefined, fallback = 'Project') {
  const types = project?.product_types.map((p) => p.type) ?? [];
  if (types.length === 0) return fallback;
  if (types.length <= 2) return types.join(' & ');
  return `${types.slice(0, 2).join(', ')} +${types.length - 2} more`;
}

// Lead stages in workflow order (StatusTypeMaster tags "Type 1".."Type 17"), named for clients.
const CLIENT_STAGES = [
  ['open', 'Enquiry'],
  ['initial-site-measurement', 'Site Measurement'],
  ['designing-stage', 'Design'],
  ['booking-stage', 'Booking'],
  ['final-site-measurement-stage', 'Final Measurement'],
  ['client-documentation-stage', 'Documentation'],
  ['client-approval-stage', 'Your Approval'],
  ['tech-check-stage', 'Technical Check'],
  ['order-login-stage', 'Order Placed'],
  ['production-stage', 'In Production'],
  ['ready-to-dispatch-stage', 'Ready to Dispatch'],
  ['site-readiness-stage', 'Site Readiness'],
  ['dispatch-planning-stage', 'Dispatch Planning'],
  ['dispatch-stage', 'Dispatched'],
  ['under-installation-stage', 'Installation'],
  ['final-handover-stage', 'Handover'],
  ['project-completed', 'Completed'],
] as const;

// The client tracker starts at booking; earlier stages aren't counted as steps.
const TRACKED_STAGES = CLIENT_STAGES.slice(
  CLIENT_STAGES.findIndex(([slug]) => slug === 'booking-stage'),
);

/** Position of a stage from booking onwards, e.g. { step: 7, total: 14 }; null otherwise. */
export function stageStep(stage: string | null) {
  const index = TRACKED_STAGES.findIndex(([slug]) => slug === stage);
  return index < 0 ? null : { step: index + 1, total: TRACKED_STAGES.length };
}

/** Client-facing stage name; unknown slugs are humanised ("some-new-stage" -> "Some New"). */
export function stageLabel(stage: string | null) {
  if (!stage) return null;
  const known = CLIENT_STAGES.find(([slug]) => slug === stage);
  if (known) return known[1];
  return stage
    .replace(/-stage$/, '')
    .split('-')
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

export const instanceStatusLabels: Record<Exclude<InstanceStatus, 'open'>, string> = {
  onHold: 'On hold',
  lostApproval: 'Lost approval',
  lost: 'Lost',
};

/** Indian-grouped rupees: 1250000 -> "₹12,50,000"; paise shown only when present. */
export function formatINR(value: number) {
  const [whole, paise] = Math.abs(value).toFixed(2).split('.');
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = rest ? `${rest},${lastThree}` : lastThree;
  return `${value < 0 ? '-' : ''}₹${grouped}${paise === '00' ? '' : `.${paise}`}`;
}
