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
  const accountType = useAppSelector((state) => state.auth.accountType);
  const enabled = accountType === 'client' || accountType === 'architect';
  return useQuery({
    queryKey: ['client-projects', accountType],
    queryFn: async () => {
      if (IS_DEMO) return demoClientProjects;
      const { data } = await apiClient.get<{ projects: ClientProject[] }>(PROJECTS_PATH);
      return data.projects;
    },
    enabled: enabled || IS_DEMO,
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
  required_documents?: TrackerDocument[];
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

export interface SiteReadinessItem {
  key: string;
  label: string;
  value: boolean | null;
  remark: string | null;
}

export interface SiteReadinessSummary {
  completed: boolean;
  items: SiteReadinessItem[];
  documents?: TrackerDocument[];
}

export interface DispatchPlanningSummary {
  required_date_for_dispatch: string | null;
  material_lift_availability: boolean | null;
  material_lift_size?: string | null;
  vehicle_approachability_for_dispatch?: boolean | null;
  onsite_contact_person_name: string | null;
  onsite_contact_person_number: string | null;
  alt_onsite_contact_person_name: string | null;
  alt_onsite_contact_person_number: string | null;
  dispatch_planning_remark: string | null;
}

export interface DispatchPlanningPayload {
  required_date_for_dispatch?: string | null;
  material_lift_availability: boolean | null;
  material_lift_size?: string | null;
  vehicle_approachability_for_dispatch?: boolean | null;
  onsite_contact_person_name: string;
  onsite_contact_person_number: string;
  alt_onsite_contact_person_name?: string | null;
  alt_onsite_contact_person_number?: string | null;
  dispatch_planning_remark?: string | null;
}

export interface PendingMaterialItem {
  id: number;
  remark: string | null;
  due_date: string | null;
  status: string;
  created_at: string;
  assigned_to: string | null;
}

export interface DispatchSummary {
  dispatch_date: string | null;
  driver_name: string | null;
  driver_number: string | null;
  vehicle_no: string | null;
  dispatch_remark: string | null;
  documents: TrackerDocument[];
  pending_materials: PendingMaterialItem[];
}

export interface InstallationInstaller {
  id: number;
  name: string;
  contact_number: string | null;
  assigned_date: string;
}

export interface InstallationDayUpdate {
  id: number;
  update_date: string;
  remark: string | null;
  created_by: string | null;
  documents: TrackerDocument[];
}

export interface InstallationSummary {
  actual_start_date: string | null;
  expected_end_date: string | null;
  actual_completion_date: string | null;
  carcass_completed?: boolean;
  carcass_completed_at?: string | null;
  shutter_completed?: boolean;
  shutter_completed_at?: string | null;
  installers: InstallationInstaller[];
  day_wise_updates: InstallationDayUpdate[];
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

export interface PreProductionSummary {
  tech_check_started_at: string | null;
  tech_check_completed_at: string | null;
  order_login_started_at: string | null;
  order_login_completed_at: string | null;
  total_instances: number;
  tech_check_count: number;
  order_login_count: number;
  production_count: number;
  items: {
    id: number;
    title: string;
    step: 'TECH_CHECK' | 'ORDER_LOGIN' | 'PRODUCTION';
  }[];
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
  is_pre_production?: boolean;
  pre_production?: PreProductionSummary | null;
  stages: TrackerStage[];
  booking: BookingConfirmation | null;
  final_measurement?: FinalMeasurementSummary | null;
  fm_checklist?: {
    product_type: string;
    sections: {
      title: string;
      fields: { label: string; value: string; group_path?: string[]; docs?: TrackerDocument[] }[];
    }[];
  }[];
  client_approval?: ClientApprovalSummary | null;
  /** Present only for vendors running Client Docs & Approval as one stage. */
  client_docs?: ClientDocsSummary | null;
  site_readiness?: SiteReadinessSummary | null;
  dispatch_planning?: DispatchPlanningSummary | null;
  dispatch?: DispatchSummary | null;
  production?: ProductionSummary | null;
  installation?: InstallationSummary | null;
  latest_update: TrackerUpdate | null;
  pending_servicing_feedback?: {
    service_schedule_id: number;
    service_no: number;
    service_type: 'free' | 'amc';
  } | null;
  servicing_feedback?: ServicingFeedback | null;
  can_give_servicing_feedback?: boolean;
  handover_feedback?: HandoverFeedback | null;
  can_give_handover_feedback?: boolean;
  ready_to_dispatch?: {
    files: TrackerDocument[];
  } | null;
  usable_handover?: {
    completed?: boolean;
    completed_at: string | null;
    client_confirmed?: boolean;
    client_confirmed_at?: string | null;
    site_photos?: TrackerDocument[];
    handover_documents?: TrackerDocument[];
  } | null;
  final_handover?: FinalHandoverSummary | null;
  servicing?: ServicingSummary | null;
  needs_usable_handover_confirmation?: boolean;
  needs_final_handover_confirmation?: boolean;
  needs_dispatch_planning_details?: boolean;
  is_so_value_received?: boolean;
  usable_handover_feedback?: UsableHandoverFeedback | null;
  can_give_usable_handover_feedback?: boolean;
}

export interface ServiceVisitItem {
  id: number;
  service_no: number;
  service_type: 'free' | 'amc';
  scheduled_for: string;
  status: 'open' | 'completed' | 'rejected';
  completed_at: string | null;
  completion_remark: string | null;
  document?: TrackerDocument | null;
  documents?: TrackerDocument[];
  feedback?: ServicingFeedback | null;
  can_give_feedback?: boolean;
}

export interface ServicingSummary {
  completed: boolean;
  services: ServiceVisitItem[];
}

export interface FinalHandoverSummary {
  completed?: boolean;
  completed_at?: string | null;
  docs_complete?: boolean;
  client_confirmed?: boolean;
  client_confirmed_at?: string | null;
  final_site_photos?: TrackerDocument[];
  warranty_card_photos?: TrackerDocument[];
  booklet_photos?: TrackerDocument[];
  form_photos?: TrackerDocument[];
  qc_documents?: TrackerDocument[];
  amc_documents?: TrackerDocument[];
}

export interface ServicingFeedback {
  id: number;
  rating: number;
  remarks: string | null;
  submitted_at: string;
}

export interface ProductionSummary {
  no_of_boxes: number | null;
  erd_date?: string | null;
  woodwork_remark: string | null;
  hardware_remark: string | null;
  woodwork_files: TrackerDocument[];
  hardware_files: TrackerDocument[];
  qc_photos: TrackerDocument[];
}

export type HandoverFeedback = ServicingFeedback;
export type UsableHandoverFeedback = ServicingFeedback;

// File links are signed for an hour; refetching after a few minutes keeps them fresh.
const TRACKER_STALE_MS = 0;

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

export function useSaveSiteReadiness(leadId: number | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      items: Array<{ key: string; value: boolean | null; remark?: string | null }>,
    ) => {
      const { data } = await apiClient.put<SiteReadinessSummary>(
        `${PROJECTS_PATH}/${leadId}/site-readiness`,
        { items },
      );
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['client-project-tracker', leadId] });
      qc.invalidateQueries({ queryKey: ['client-projects'] });
    },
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

export function useSubmitServicingFeedback(leadId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      rating: number;
      remarks: string | null;
      service_schedule_id?: number;
    }) => {
      const { data } = await apiClient.post<{ servicing_feedback: ServicingFeedback }>(
        `${PROJECTS_PATH}/${leadId}/servicing-feedback`,
        payload,
      );
      return data.servicing_feedback;
    },
    onSuccess: (res, variables) => {
      queryClient.setQueryData<ProjectTrackerData>(['client-project-tracker', leadId], (old) =>
        old
          ? {
              ...old,
              servicing_feedback: res,
              can_give_servicing_feedback: false,
              pending_servicing_feedback: null,
              servicing: old.servicing
                ? {
                    ...old.servicing,
                    services: old.servicing.services.map((s) =>
                      variables.service_schedule_id && s.id === variables.service_schedule_id
                        ? { ...s, feedback: res, can_give_feedback: false }
                        : s,
                    ),
                  }
                : old.servicing,
            }
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['client-project-tracker'] });
    },
  });
}

export function useSubmitHandoverFeedback(leadId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { rating: number; remarks: string | null }) => {
      const { data } = await apiClient.post<{ handover_feedback: HandoverFeedback }>(
        `${PROJECTS_PATH}/${leadId}/handover-feedback`,
        payload,
      );
      return data.handover_feedback;
    },
    onSuccess: (res) => {
      queryClient.setQueryData<ProjectTrackerData>(['client-project-tracker', leadId], (old) =>
        old
          ? {
              ...old,
              handover_feedback: res,
              can_give_handover_feedback: false,
            }
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['client-project-tracker'] });
    },
  });
}

export function useSubmitUsableHandoverFeedback(leadId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { rating: number; remarks: string | null }) => {
      const { data } = await apiClient.post<{ usable_handover_feedback: UsableHandoverFeedback }>(
        `${PROJECTS_PATH}/${leadId}/usable-handover-feedback`,
        payload,
      );
      return data.usable_handover_feedback;
    },
    onSuccess: (res) => {
      queryClient.setQueryData<ProjectTrackerData>(['client-project-tracker', leadId], (old) =>
        old
          ? {
              ...old,
              usable_handover_feedback: res,
              can_give_usable_handover_feedback: false,
            }
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['client-project-tracker'] });
    },
  });
}

export function useConfirmUsableHandover(leadId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      console.log('[useConfirmUsableHandover] calling POST for leadId:', leadId);
      const { data } = await apiClient.post<{
        usable_handover_client_confirmed: boolean;
        usable_handover_client_confirmed_at: string;
      }>(`${PROJECTS_PATH}/${leadId}/usable-handover-confirm`);
      console.log('[useConfirmUsableHandover] response:', data);
      return data;
    },
    onSuccess: (res) => {
      queryClient.setQueryData<ProjectTrackerData>(['client-project-tracker', leadId], (old) => {
        if (!old) return old;
        return {
          ...old,
          needs_usable_handover_confirmation: false,
          can_give_usable_handover_feedback:
            !old.usable_handover_feedback && Boolean(old.usable_handover?.completed),
          usable_handover: old.usable_handover
            ? {
                ...old.usable_handover,
                client_confirmed: true,
                client_confirmed_at:
                  res.usable_handover_client_confirmed_at ?? new Date().toISOString(),
              }
            : old.usable_handover,
        };
      });
      void queryClient.invalidateQueries({ queryKey: ['client-project-tracker'] });
    },
    onError: (err) => {
      console.log('[useConfirmUsableHandover] error:', err);
    },
  });
}

export function useConfirmFinalHandover(leadId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<{
        final_handover_client_confirmed: boolean;
        final_handover_client_confirmed_at: string;
      }>(`${PROJECTS_PATH}/${leadId}/final-handover-confirm`);
      return data;
    },
    onSuccess: (res) => {
      queryClient.setQueryData<ProjectTrackerData>(['client-project-tracker', leadId], (old) => {
        if (!old) return old;
        return {
          ...old,
          needs_final_handover_confirmation: false,
          can_give_handover_feedback:
            !old.handover_feedback &&
            Boolean(old.final_handover?.docs_complete || old.final_handover?.completed),
          final_handover: old.final_handover
            ? {
                ...old.final_handover,
                client_confirmed: true,
                client_confirmed_at:
                  res.final_handover_client_confirmed_at ?? new Date().toISOString(),
              }
            : old.final_handover,
        };
      });
      void queryClient.invalidateQueries({ queryKey: ['client-project-tracker'] });
    },
  });
}

export function useSubmitDispatchPlanning(leadId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: DispatchPlanningPayload) => {
      const { data } = await apiClient.post<{ dispatch_planning: DispatchPlanningSummary }>(
        `${PROJECTS_PATH}/${leadId}/dispatch-planning`,
        payload,
      );
      return data.dispatch_planning;
    },
    onSuccess: (res) => {
      queryClient.setQueryData<ProjectTrackerData>(['client-project-tracker', leadId], (old) =>
        old
          ? {
              ...old,
              dispatch_planning: res,
              needs_dispatch_planning_details: false,
            }
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['client-project-tracker'] });
    },
  });
}

export function isSmallOrderProject(
  project: Pick<ClientProject, 'lead_code' | 'product_types'>,
) {
  return (
    /^SO\d*-/i.test(project.lead_code) ||
    project.product_types.some((pt) => pt.type.toLowerCase() === 'small order')
  );
}

export function primaryClientProjects(projects: ClientProject[] | undefined) {
  if (!projects?.length) return [];
  const main = projects.filter((p) => !isSmallOrderProject(p));
  return main.length > 0 ? main : projects;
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

/** Completion percentage (0-100) derived from the lead's current stage in CLIENT_STAGES. */
export function stageProgress(stage: string | null): number {
  if (!stage) return 0;
  const index = CLIENT_STAGES.findIndex(([slug]) => slug === stage);
  if (index === -1) return 0;
  return Math.round(((index + 1) / CLIENT_STAGES.length) * 100);
}


/** Indian-grouped rupees: 1250000 -> "₹12,50,000"; paise shown only when present. */
export function formatINR(value: number) {
  const [whole, paise] = Math.abs(value).toFixed(2).split('.');
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = rest ? `${rest},${lastThree}` : lastThree;
  return `${value < 0 ? '-' : ''}₹${grouped}${paise === '00' ? '' : `.${paise}`}`;
}
