import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';

import { apiClient } from '@/lib/apiClient';
import { IS_DEMO } from '@/lib/demo';
import { demoClientProjects, demoProjectTracker, demoProjectUpdates } from '@/lib/projects-mock';
import { useAppSelector } from '@/store';

// Client-only endpoints from the backend's furnixcrm-mobile-app module.
const PROJECTS_PATH = '/furnixcrm-mobile-app/client/projects';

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

export function useClientProjects() {
  const isClient = useAppSelector((state) => state.auth.accountType === 'client');
  return useQuery({
    queryKey: ['client-projects'],
    queryFn: async () => {
      if (IS_DEMO) return demoClientProjects;
      const { data } = await apiClient.get<{ projects: ClientProject[] }>(PROJECTS_PATH);
      return data.projects;
    },
    enabled: isClient || IS_DEMO,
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

export interface FinalMeasurementSummary {
  completed_at: string | null;
  notes: string | null;
  measurement_documents: TrackerDocument[];
  site_photos: TrackerDocument[];
}

export interface ClientApprovalSummary {
  approved: boolean;
  stage_reached_at: string | null;
  ppt_documents: TrackerDocument[];
  quote_documents: TrackerDocument[];
}

export interface DesignSelectionGroup {
  /** Chosen finishes / types, e.g. "BWP Ply" or "Laminate · Matte". */
  options: string[];
  remark: string | null;
  /** Flagged in the open change request and not updated yet. */
  changes_required?: boolean;
  /** Updated after the client asked for changes. */
  revised?: boolean;
}

export interface InstanceDesignSelections {
  id: number | null;
  title: string;
  carcass: DesignSelectionGroup | null;
  shutter: DesignSelectionGroup | null;
  hardware: DesignSelectionGroup | null;
}

export type DesignReviewItemType = 'PRESENTATION' | 'CARCASS' | 'SHUTTER' | 'HANDLES';

export interface DesignReviewItem {
  type: DesignReviewItemType;
  label: string;
  instance_id: number | null;
  instance_title: string | null;
  revised: boolean;
}

/** NOT_READY / READY_TO_REQUEST: team still preparing · PENDING: awaiting the client · CHANGES_REQUIRED · APPROVED. */
export type DesignReviewStatus =
  | 'NOT_READY'
  | 'READY_TO_REQUEST'
  | 'PENDING'
  | 'CHANGES_REQUIRED'
  | 'APPROVED';

export interface DesignReviewSummary {
  status: DesignReviewStatus;
  can_decide: boolean;
  round: number;
  change_request: {
    remark: string | null;
    created_at: string;
    resent_at: string | null;
    items: DesignReviewItem[];
  } | null;
  approval: { remark: string | null; created_at: string; by_team: boolean } | null;
}

export type ClientDocsDocument = TrackerDocument & { revised?: boolean };

/** Merged "Client Docs & Approval" stage: lead-level presentation + per-instance selections. */
export interface ClientDocsSummary {
  approved: boolean;
  stage_reached_at: string | null;
  presentation_documents: ClientDocsDocument[];
  presentation_changes_required?: boolean;
  instances: InstanceDesignSelections[];
  review?: DesignReviewSummary | null;
}

export type DesignReviewPayload =
  | { decision: 'APPROVED'; remark?: string }
  | {
      decision: 'CHANGES_REQUIRED';
      remark: string;
      items: { type: DesignReviewItemType; instance_id: number | null }[];
    };

/** Client approves the designs or asks for changes; refreshes the tracker afterwards. */
export function useSubmitDesignReview(leadId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: DesignReviewPayload) => {
      const { data } = await apiClient.post<{ client_docs: ClientDocsSummary | null }>(
        `${PROJECTS_PATH}/${leadId}/design-review`,
        payload,
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData<ProjectTrackerData>(['client-project-tracker', leadId], (old) =>
        old ? { ...old, client_docs: data.client_docs } : old,
      );
      queryClient.invalidateQueries({ queryKey: ['client-project-tracker', leadId] });
      queryClient.invalidateQueries({ queryKey: ['client-project-updates', leadId] });
    },
  });
}

/** Readable message for a failed review submission. */
export function designReviewError(error: unknown) {
  if (isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string' && message) return message;
    if (!error.response) return 'No connection. Check your internet and try again.';
  }
  return 'Something went wrong. Please try again.';
}

export type StageKey =
  | 'BOOKING'
  | 'FINAL_MEASUREMENT'
  | 'CLIENT_DOCUMENTATION'
  | 'CLIENT_APPROVAL'
  | 'PRODUCTION'
  | 'READY_TO_DISPATCH'
  | 'SITE_READINESS'
  | 'DISPATCH_PLANNING'
  | 'DISPATCH'
  | 'INSTALLATION'
  | 'HANDOVER'
  | 'SERVICING';

export type StageStatus = 'PENDING' | 'IN_PROGRESS' | 'ON_HOLD' | 'DELAYED' | 'COMPLETED';

export interface TrackerStage {
  key: StageKey;
  name: string;
  status: StageStatus;
  started_at: string | null;
  completed_at: string | null;
  /** Date-only strings (YYYY-MM-DD). */
  original_expected_date: string | null;
  /** Latest approved date: the current commitment. */
  latest_expected_date: string | null;
  revised: boolean;
  /** Each item's status, for stages where items move separately. */
  items: { id: number; title: string; status: StageStatus }[] | null;
}

export interface CurrentStage extends TrackerStage {
  description: string;
  department: string;
  remark: string | null;
  remark_at: string | null;
  hold: {
    status: 'ON_HOLD' | 'DELAYED';
    reason: string | null;
    action: string | null;
    resume_date: string | null;
    since: string | null;
  } | null;
}

export interface TrackerFile {
  id: number;
  name: string;
  media_type: 'PHOTO' | 'VIDEO' | 'DOCUMENT';
  url: string;
}

export interface TrackerUpdate {
  id: string;
  /** MANUAL, HOLD, DELAYED, RESUMED, REVISION, or MILESTONE (stage reached). */
  kind: string;
  stage: StageKey;
  stage_name: string;
  title: string;
  description: string | null;
  at: string;
  files: TrackerFile[];
}

/** Client Project Tracker for one booking. */
export interface ProjectTrackerData {
  project: {
    lead_id: number;
    lead_code: string;
    name: string;
    client_name: string;
    site_address: string | null;
    completed: boolean;
    completed_at: string | null;
    milestones_completed: number;
    milestones_total: number;
  };
  expected_completion: { original: string | null; latest: string | null };
  current: CurrentStage | null;
  stages: TrackerStage[];
  booking: BookingConfirmation | null;
  final_measurement?: FinalMeasurementSummary | null;
  client_approval?: ClientApprovalSummary | null;
  /** Present only for vendors running Client Docs & Approval as one stage. */
  client_docs?: ClientDocsSummary | null;
  latest_update: TrackerUpdate | null;
}

// File links are signed for an hour; refetching after a few minutes keeps them fresh.
const TRACKER_STALE_MS = 5 * 60_000;

export function useProjectTracker(leadId: number | undefined) {
  return useQuery({
    queryKey: ['client-project-tracker', leadId],
    queryFn: async () => {
      if (IS_DEMO) return demoProjectTracker(leadId);
      const { data } = await apiClient.get<ProjectTrackerData>(`${PROJECTS_PATH}/${leadId}/tracker`);
      return data;
    },
    enabled: leadId !== undefined,
    staleTime: TRACKER_STALE_MS,
  });
}

export function useProjectUpdates(leadId: number | undefined) {
  return useQuery({
    queryKey: ['client-project-updates', leadId],
    queryFn: async () => {
      if (IS_DEMO) return demoProjectUpdates(leadId);
      const { data } = await apiClient.get<{ updates: TrackerUpdate[] }>(
        `${PROJECTS_PATH}/${leadId}/updates`,
      );
      return data.updates;
    },
    enabled: leadId !== undefined,
    staleTime: TRACKER_STALE_MS,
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


/** Indian-grouped rupees: 1250000 -> "₹12,50,000"; paise shown only when present. */
export function formatINR(value: number) {
  const [whole, paise] = Math.abs(value).toFixed(2).split('.');
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = rest ? `${rest},${lastThree}` : lastThree;
  return `${value < 0 ? '-' : ''}₹${grouped}${paise === '00' ? '' : `.${paise}`}`;
}
