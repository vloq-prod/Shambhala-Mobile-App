import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';

// A lead's full details for staff, from the same endpoints the web CRM's
// lead details page uses (VLOQ-CRM-FRONTEND lead-details-grouped.tsx and its
// tabs: History, Payment, Documents, To-Do Task, Chats).

const STALE = 60 * 1000;

// ─── Lead ───────────────────────────────────────────────────────────────────

type Named = { id?: number; user_name?: string | null } | null | undefined;

export interface StaffLead {
  id: number;
  lead_code: string | null;
  account_id: number | null;
  firstname: string | null;
  lastname: string | null;
  email: string | null;
  contact_no: string | null;
  country_code: string | null;
  alt_contact_no: string | null;
  site_address: string | null;
  site_map_link: string | null;
  archetech_name: string | null;
  archetech_number: string | null;
  designer_remark: string | null;
  remark: string | null;
  priority: string | null;
  order_number: string | null;
  created_at: string | null;
  updated_at: string | null;
  franchise_id: number | null;
  is_blocked: boolean;
  is_draft: boolean;
  is_small_order_request: boolean;
  is_fast_production: boolean;
  is_amc_opted?: boolean | null;
  final_handover_client_confirmed?: boolean | null;
  final_handover_marked_at?: string | null;
  onsite_contact_person_name: string | null;
  onsite_contact_person_number: string | null;
  total_project_amount: number | null;
  booking_amount: number | null;
  pending_amount: number | null;
  mrp_value: number | null;
  statusType: { tag?: string | null; type?: string | null } | null;
  franchise: { moduled_for_b2b?: boolean | null } | null;
  smallOrderRequest: { request_source?: string | null } | null;
  assignedTo: Named;
  createdBy: Named;
  siteType: { type?: string | null } | null;
  source: { type?: string | null } | null;
  siteSupervisors?: { supervisor?: Named }[];
  assigned_ism_user_from_mapping?: { user_name?: string | null } | null;
  assigned_site_supervisor_from_mapping?: { user_name?: string | null } | null;
  assigned_designers_from_mapping?: { user_name?: string | null }[];
  productMappings?: { productType?: { type?: string | null } | null }[];
  leadProductStructureMapping?: { productStructure?: { type?: string | null } | null }[];
  documents?: {
    id: number;
    doc_og_name?: string | null;
    signed_url?: string | null;
    signedUrl?: string | null;
  }[];
}

export function useStaffLead(vendorId: number, userId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: { lead: StaffLead } }>(
        `/leads/get-lead/${leadId}/vendor/${vendorId}/user/${userId}`,
      );
      return data.data.lead;
    },
    enabled: !!vendorId && !!leadId && !!userId,
    staleTime: STALE,
  });
}

/** Whether the merged "Client Docs & Approval" stage applies to this lead. */
export function useLeadMergedStage(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-app-access', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ is_client_docs_approval_merged?: boolean }>(
        `/leads/app-access/vendorId/${vendorId}/leadId/${leadId}`,
      );
      return data?.is_client_docs_approval_merged === true;
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
    // Older backends don't have this route: treat as not merged.
    retry: false,
  });
}

// ─── Files ──────────────────────────────────────────────────────────────────

export interface LeadFile {
  id: number | string;
  name: string;
  url: string | null;
  createdAt?: string | null;
  by?: string | null;
  group?: string | null;
  /** Tech check review status (APPROVED / PENDING / REJECTED), when the file has one. */
  status?: string | null;
  instanceId?: number | null;
}

// ─── Documents (all stages) ─────────────────────────────────────────────────

interface RawStageDoc {
  id: number;
  doc_og_name: string;
  doc_title?: string | null;
  created_at?: string | null;
  signed_url?: string | null;
  instance_title?: string | null;
}

export interface StageDocs {
  stageId: string;
  totalFiles: number;
  instanceGroups: {
    instanceId: number | null;
    instanceTitle: string | null;
    docGroups: { title: string; totalDocs: number; docs: RawStageDoc[] }[];
  }[];
}

export function useLeadDocuments(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-docs', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: StageDocs[] }>(
        `/leads/vendorId/${vendorId}/leadId/${leadId}/all-documents`,
      );
      return data.data ?? [];
    },
    enabled: !!vendorId && !!leadId,
    staleTime: 2 * STALE,
  });
}

/** One stage's documents as flat files, grouped by their document title. */
export function stageFiles(stage: StageDocs | undefined): LeadFile[] {
  if (!stage) return [];
  return stage.instanceGroups.flatMap((ig) =>
    ig.docGroups.flatMap((g) =>
      g.docs.map((d) => ({
        id: d.id,
        name: d.doc_og_name,
        url: d.signed_url ?? null,
        createdAt: d.created_at ?? null,
        group: [ig.instanceTitle, g.title].filter(Boolean).join(' · ') || null,
      })),
    ),
  );
}

// ─── History ────────────────────────────────────────────────────────────────

export type HistoryType = 'Lead' | 'Task' | 'FollowUp' | 'Approval' | 'TrackTrace';

export interface LeadLog {
  id: number;
  action: string;
  action_type: string | null;
  task_id?: number | null;
  created_at: string;
  created_by: { id: number; name: string | null; role: string | null } | null;
  docs: { id: number; original_name?: string | null; signedUrl?: string | null }[];
}

export function useLeadLogs(vendorId: number, leadId: number, historyType?: HistoryType) {
  return useInfiniteQuery({
    queryKey: ['staff-lead-logs', vendorId, leadId, historyType ?? 'all'],
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam }) => {
      const { data } = await apiClient.get<{
        data: LeadLog[];
        meta: { hasMore: boolean; nextCursor: number | null };
      }>(`/leads/vendorId/${vendorId}/leadId/${leadId}/logs`, {
        params: { limit: 20, cursor: pageParam, history_type: historyType },
      });
      return data;
    },
    getNextPageParam: (last) =>
      last.meta?.hasMore && last.meta.nextCursor ? last.meta.nextCursor : undefined,
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

// ─── Payments ───────────────────────────────────────────────────────────────

export interface PaymentLog {
  id: number;
  amount: number | null;
  status_type: string | null;
  product_type_id: number | null;
  payment_text: string | null;
  payment_date: string | null;
  entry_date: string | null;
  entered_by: string | null;
  payment_file: {
    doc_og_name?: string | null;
    signed_url?: string | null;
    signedUrl?: string | null;
  } | null;
}

export interface PaymentRecords {
  project_finance: {
    total_project_amount: number | null;
    pending_amount: number | null;
    booking_amount: number | null;
    mrp_value: number | null;
  } | null;
  payment_logs: PaymentLog[];
}

export function usePaymentRecords(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-payments', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<PaymentRecords>(
        `/leads/bookingStage/payment-records/leadId/${leadId}/payments`,
        { params: { vendorId } },
      );
      return data;
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

// ─── To-Do tasks ────────────────────────────────────────────────────────────

export interface LeadTask {
  id: number;
  task_type: string;
  lead_stage: string | null;
  due_date: string | null;
  remark: string | null;
  status: string;
  user: { user_name?: string | null } | null;
  createdBy: { user_name?: string | null } | null;
}

export function useLeadTasks(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-tasks', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: LeadTask[] }>(
        `/leads/tasks/vendorId/${vendorId}/leadId/${leadId}/active-tasks`,
      );
      return data.data ?? [];
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

// ─── Internal lead chat ─────────────────────────────────────────────────────

export interface LeadChatMessage {
  id: number;
  sender_id: number;
  sender?: { id: number; user_name: string; role: string } | null;
  message_type: 'text' | 'attachment';
  message_text: string | null;
  created_at: string;
  attachments?: { id: number; doc_og_name: string; signed_url: string }[];
  reply_to?: {
    sender_name: string;
    message_text: string | null;
    attachment_name: string | null;
  } | null;
}

export function useLeadChatRoom(leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-chat-room', leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ exists: boolean }>(`/leads/chats/lead/${leadId}`);
      return data.exists === true;
    },
    enabled: !!leadId,
    staleTime: STALE,
  });
}

export function useCreateLeadChatRoom(leadId: number, userId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post(`/leads/chats/lead/${leadId}`, { user_id: userId });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['staff-lead-chat-room', leadId] }),
  });
}

export function useLeadChatMessages(vendorId: number, leadId: number, enabled: boolean) {
  return useQuery({
    queryKey: ['staff-lead-chat', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        todayMessages: LeadChatMessage[];
        messages: LeadChatMessage[];
      }>('/leads/chats/messages', {
        params: { lead_id: leadId, vendor_id: vendorId, page: 1, limit: 100 },
      });
      // Both lists come newest first; the screen shows newest at the bottom.
      const all = [...(data.todayMessages ?? []), ...(data.messages ?? [])];
      const seen = new Set<number>();
      return all
        .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
        .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
    },
    enabled: enabled && !!vendorId && !!leadId,
    refetchInterval: enabled ? 15 * 1000 : false,
  });
}

export function useSendLeadChatMessage(vendorId: number, leadId: number, userId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (text: string) => {
      const form = new FormData();
      form.append('lead_id', String(leadId));
      form.append('vendor_id', String(vendorId));
      form.append('user_id', String(userId));
      form.append('message_text', text);
      await apiClient.post('/leads/chats/messages', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['staff-lead-chat', vendorId, leadId] }),
  });
}

// ─── Stage: Site Measurement ────────────────────────────────────────────────

interface RawIsmDoc {
  id: number;
  originalName?: string | null;
  uploadedAt?: string | null;
  signedUrl?: string | null;
}

export interface SiteMeasurementData {
  documents: LeadFile[];
  photos: LeadFile[];
  paymentImages: LeadFile[];
  payment: { amount: number | null; date: string | null; text: string | null } | null;
}

const ismFile = (d: RawIsmDoc): LeadFile => ({
  id: d.id,
  name: d.originalName ?? 'Document',
  url: d.signedUrl ?? null,
  createdAt: d.uploadedAt ?? null,
});

export function useSiteMeasurement(leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-ism', leadId],
    queryFn: async (): Promise<SiteMeasurementData> => {
      const { data } = await apiClient.get<{
        data: {
          current_site_photos?: RawIsmDoc[];
          initial_site_measurement_documents?: RawIsmDoc[];
          initial_site_measurement_payment_details?: RawIsmDoc[];
          payment_info?: {
            amount?: number | null;
            payment_date?: string | null;
            payment_text?: string | null;
          } | null;
        };
      }>(`/leads/initial-site-measurement/leadId/${leadId}`);
      const d = data.data ?? {};
      return {
        documents: (d.initial_site_measurement_documents ?? []).map(ismFile),
        photos: (d.current_site_photos ?? []).map(ismFile),
        paymentImages: (d.initial_site_measurement_payment_details ?? []).map(ismFile),
        payment: d.payment_info
          ? {
              amount: d.payment_info.amount ?? null,
              date: d.payment_info.payment_date ?? null,
              text: d.payment_info.payment_text ?? null,
            }
          : null,
      };
    },
    enabled: !!leadId,
    staleTime: STALE,
  });
}

// ─── Stage: Designing ───────────────────────────────────────────────────────

interface RawDesignDoc {
  id: number;
  doc_og_name: string;
  created_at?: string | null;
  signedUrl?: string | null;
  createdBy?: { user_name?: string | null } | null;
  productType?: { type?: string | null } | null;
  productStructureInstance?: { title?: string | null } | null;
}

const designFile = (d: RawDesignDoc): LeadFile => ({
  id: d.id,
  name: d.doc_og_name,
  url: d.signedUrl ?? null,
  createdAt: d.created_at ?? null,
  by: d.createdBy?.user_name ?? null,
  group: d.productStructureInstance?.title ?? d.productType?.type ?? null,
});

export function useDesignDocs(
  vendorId: number,
  leadId: number,
  kind: 'design-quotation-documents' | 'design-stage1-documents',
) {
  return useQuery({
    queryKey: ['staff-lead-design', vendorId, leadId, kind],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: { documents?: RawDesignDoc[] } }>(
        `/leads/designing-stage/${vendorId}/${leadId}/${kind}`,
      );
      return (data.data?.documents ?? []).map(designFile);
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export interface DesignMeeting {
  id: number;
  date: string | null;
  description: string | null;
  by: string | null;
  files: LeadFile[];
}

export function useDesignMeetings(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-design-meetings', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        meetings?: (Record<string, unknown> & {
          id: number;
          date?: string | null;
          meeting_date?: string | null;
          desc?: string | null;
          description?: string | null;
          createdBy?: { user_name?: string | null } | null;
          designMeetingDocsMapping?: { document?: RawDesignDoc | null }[];
          documents?: RawDesignDoc[];
        })[];
      }>(`/leads/designing-stage/${vendorId}/${leadId}/design-meetings`);
      return (data.meetings ?? []).map((m): DesignMeeting => ({
        id: m.id,
        date: m.date ?? m.meeting_date ?? null,
        description: m.desc ?? m.description ?? null,
        by: m.createdBy?.user_name ?? null,
        files: [
          ...(m.designMeetingDocsMapping ?? []).flatMap((x) => (x.document ? [x.document] : [])),
          ...(m.documents ?? []),
        ].map(designFile),
      }));
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

// ─── Stage: Booking ─────────────────────────────────────────────────────────

export interface BookingData {
  finalBookingAmount: number | null;
  bookingAmount: number | null;
  mrpValue: number | null;
  documents: LeadFile[];
  supervisors: { userName: string; status: string }[];
}

export function useBookingDetails(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-booking', vendorId, leadId],
    queryFn: async (): Promise<BookingData> => {
      const { data } = await apiClient.get<{
        data: {
          finalBookingAmount?: number | null;
          bookingAmount?: number | null;
          mrpValue?: number | null;
          documents?: {
            id: number;
            originalName?: string;
            signedUrl?: string;
            created_at?: string;
          }[];
          supervisors?: { userName: string; status: string }[];
        };
      }>(`/leads/bookingStage/vendor/${vendorId}/lead/${leadId}`);
      const d = data.data ?? {};
      return {
        finalBookingAmount: d.finalBookingAmount ?? null,
        bookingAmount: d.bookingAmount ?? null,
        mrpValue: d.mrpValue ?? null,
        documents: (d.documents ?? []).map((x) => ({
          id: x.id,
          name: x.originalName ?? 'Document',
          url: x.signedUrl ?? null,
          createdAt: x.created_at ?? null,
        })),
        supervisors: d.supervisors ?? [],
      };
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

// ─── Phase 2 stages (Final Measurement → Ready To Dispatch) ─────────────────

type RawDoc = {
  id: number;
  doc_og_name?: string | null;
  original_name?: string | null;
  signed_url?: string | null;
  signedUrl?: string | null;
  url?: string | null;
  created_at?: string | null;
  tech_check_status?: string | null;
  product_structure_instance_id?: number | null;
};

export const toFile = (d: RawDoc, group?: string | null): LeadFile => ({
  id: d.id,
  name: d.doc_og_name ?? d.original_name ?? 'File',
  url: d.signed_url ?? d.signedUrl ?? d.url ?? null,
  createdAt: d.created_at ?? null,
  status: d.tech_check_status ?? null,
  instanceId: d.product_structure_instance_id ?? null,
  group: group ?? null,
});

export interface LeadInstance {
  id: number;
  title: string;
  productType: string | null;
  techCheckDone: boolean;
  orderLoginDone: boolean;
  productionDone: boolean;
  preProdDone: boolean;
  noOfBoxes: number | null;
}

/** The lead's product-structure instances (per-instance stages pick one). */
export function useLeadInstances(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-instances', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: (Record<string, unknown> & {
          id: number;
          title?: string | null;
          is_tech_check_completed?: boolean | null;
          is_order_login_completed?: boolean | null;
          is_production_completed?: boolean | null;
          is_pre_prod_done?: boolean | null;
          no_of_boxes?: number | null;
          productType?: { type?: string | null } | null;
          productStructure?: { type?: string | null } | null;
        })[];
      }>(`/leads/lead/${leadId}/vendor/${vendorId}/product-structure-instances`);
      return (data.data ?? []).map((i): LeadInstance => ({
        id: i.id,
        title: i.title ?? i.productStructure?.type ?? `Item ${i.id}`,
        productType: i.productType?.type ?? null,
        techCheckDone: i.is_tech_check_completed === true,
        orderLoginDone: i.is_order_login_completed === true,
        productionDone: i.is_production_completed === true,
        preProdDone: i.is_pre_prod_done === true,
        noOfBoxes: i.no_of_boxes ?? null,
      }));
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

/** Any of the web's plain "list of files" endpoints, optionally per instance. */
export function useFileEndpoint(
  name: string,
  url: string,
  instanceId?: number | null,
  enabled = true,
) {
  return useQuery({
    queryKey: ['staff-lead-files', name, url, instanceId ?? null],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data?: RawDoc[]; remark?: string | null }>(url, {
        params: instanceId != null ? { instance_id: instanceId } : undefined,
      });
      return {
        files: (Array.isArray(data.data) ? data.data : []).map((d) => toFile(d)),
        remark: data.remark ?? null,
      };
    },
    enabled,
    staleTime: STALE,
  });
}

export function useFinalMeasurement(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-fm', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: {
          measurementDocs?: RawDoc[];
          sitePhotos?: RawDoc[];
          final_desc_note?: string | null;
        };
      }>(`/leads/final-measurement/vendorId/${vendorId}/LeadId/${leadId}`);
      const d = data.data ?? {};
      return {
        documents: (d.measurementDocs ?? []).map((x) => toFile(x)),
        photos: (d.sitePhotos ?? []).map((x) => toFile(x)),
        note: d.final_desc_note ?? null,
      };
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

// FM Requirements checklist (vendor-defined form, answers per product type).
export type FMFieldType =
  'text' | 'yes_no' | 'choice' | 'group' | 'upload' | 'observations' | 'tab';
export interface FMField {
  key: string;
  label: string;
  type: FMFieldType;
  fields?: FMField[];
  options?: { key: string; label: string; fields: FMField[] }[];
  purpose?: string;
}
export type FMValue = string | string[] | { title: string; remark: string }[];
export interface FMResponse {
  product_type_id: number;
  productType?: { type?: string | null } | null;
  is_complete: boolean;
  updated_at: string | null;
  field_snapshot: FMField[];
  answers: Record<string, FMValue>;
}
export interface FMUpload {
  id: string;
  original_name: string;
  url: string;
  created_at: string | null;
  mime_type: string;
}

export function useFMRequirements(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-fm-req', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: { responses?: FMResponse[]; uploads?: FMUpload[] };
      }>(`/leads/fm-requirements/vendor/${vendorId}/lead/${leadId}`);
      return { responses: data.data?.responses ?? [], uploads: data.data?.uploads ?? [] };
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
    retry: false,
  });
}

export interface ClientDocsData {
  instances: { id: number; title: string }[];
  /** instance id → project (ppt) and design (pytha) files; key 0 = lead level. */
  byInstance: Record<number, { project: LeadFile[]; design: LeadFile[] }>;
}

export function useClientDocs(vendorId: number, leadId: number, userId: number) {
  return useQuery({
    queryKey: ['staff-lead-client-docs', vendorId, leadId],
    queryFn: async (): Promise<ClientDocsData> => {
      type Docs = { ppt?: RawDoc[]; pytha?: RawDoc[] };
      const { data } = await apiClient.get<{
        data: {
          documents?: Docs;
          documents_by_instance?: {
            instance_id: number;
            instance_title: string;
            documents?: Docs;
          }[];
        };
      }>(`/leads/client-documentation/vendorId/${vendorId}/leadId/${leadId}`, {
        params: { userId },
      });
      const d = data.data ?? {};
      const pick = (docs?: Docs) => ({
        project: (docs?.ppt ?? []).map((x) => toFile(x)),
        design: (docs?.pytha ?? []).map((x) => toFile(x)),
      });
      const groups = d.documents_by_instance ?? [];
      const byInstance: ClientDocsData['byInstance'] = { 0: pick(d.documents) };
      for (const g of groups) byInstance[g.instance_id] = pick(g.documents);
      return {
        instances: groups.map((g) => ({ id: g.instance_id, title: g.instance_title })),
        byInstance,
      };
    },
    enabled: !!vendorId && !!leadId && !!userId,
    staleTime: STALE,
  });
}

export interface DesignSelection {
  id: number;
  type: string;
  desc: string | null;
  instanceId: number | null;
  instanceTitle: string | null;
}

export function useDesignSelections(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-selections', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data?: {
          id: number;
          type: string;
          desc?: string | null;
          product_structure_instance_id?: number | null;
          productStructureInstance?: { title?: string | null } | null;
        }[];
      }>(`/leads/designing-stage/${vendorId}/${leadId}/design-selections`);
      return (data.data ?? []).map((s): DesignSelection => ({
        id: s.id,
        type: s.type,
        desc: s.desc && s.desc !== 'NULL' ? s.desc : null,
        instanceId: s.product_structure_instance_id ?? null,
        instanceTitle: s.productStructureInstance?.title ?? null,
      }));
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export function useClientApproval(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-client-approval', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: {
          screenshots?: RawDoc[];
          paymentInfo?: {
            amount?: number | null;
            payment_date?: string | null;
            payment_text?: string | null;
          } | null;
          paymentFile?: (RawDoc & { doc_original_name?: string | null }) | null;
          leadUserMapping?: { user?: { user_name?: string | null } | null } | null;
        };
      }>(`/leads/client-approval/details/vendorId/${vendorId}/leadId/${leadId}`);
      const d = data.data ?? {};
      return {
        screenshots: (d.screenshots ?? []).map((x) => toFile(x)),
        payment: d.paymentInfo
          ? {
              amount: d.paymentInfo.amount ?? null,
              date: d.paymentInfo.payment_date ?? null,
              text: d.paymentInfo.payment_text ?? null,
            }
          : null,
        paymentFile: d.paymentFile
          ? toFile({
              ...d.paymentFile,
              doc_og_name: d.paymentFile.doc_original_name ?? d.paymentFile.doc_og_name,
            })
          : null,
        techCheckUser: d.leadUserMapping?.user?.user_name ?? null,
      };
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export interface DesignReviewEntry {
  id: number;
  decision: 'REQUESTED' | 'APPROVED' | 'CHANGES_REQUIRED';
  remark: string | null;
  created_at: string;
  decided_by: { kind: 'client' } | { kind: 'staff'; name: string | null };
  items: { label: string; instance_title: string | null }[];
}

export interface DesignReviewState {
  status: 'NOT_READY' | 'READY_TO_REQUEST' | 'PENDING' | 'CHANGES_REQUIRED' | 'APPROVED';
  legacy_approved: boolean;
  round: number;
  requested_at: string | null;
  missing_requirements: string[];
  approval: DesignReviewEntry | null;
  history: DesignReviewEntry[];
}

export function useDesignReview(vendorId: number, leadId: number, enabled: boolean) {
  return useQuery({
    queryKey: ['staff-lead-design-review', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: DesignReviewState }>(
        `/leads/client-design-review/vendorId/${vendorId}/leadId/${leadId}`,
      );
      return data.data;
    },
    enabled: enabled && !!vendorId && !!leadId,
    staleTime: STALE,
    retry: false,
  });
}

export interface OrderLoginItem {
  id: number;
  itemType: string;
  desc: string | null;
  vendorName: string | null;
  vendorContact: string | null;
  inHouse: boolean;
  estimatedDate: string | null;
  completedDate: string | null;
  completed: boolean;
}

export function useOrderLogin(vendorId: number, leadId: number, instanceId: number | null) {
  return useQuery({
    queryKey: ['staff-lead-order-login', vendorId, leadId, instanceId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data?: {
          id: number;
          item_type: string;
          item_desc?: string | null;
          estimated_completion_date?: string | null;
          completion_date?: string | null;
          is_completed?: boolean;
          companyVendor?: {
            company_name?: string | null;
            contact_no?: string | null;
            in_house?: boolean;
          } | null;
        }[];
      }>(`/leads/production/order-login/vendorId/${vendorId}/get-order-login-details`, {
        params: { lead_id: leadId, ...(instanceId != null ? { instance_id: instanceId } : {}) },
      });
      return (data.data ?? []).map((r): OrderLoginItem => ({
        id: r.id,
        itemType: r.item_type,
        desc: r.item_desc && r.item_desc !== 'N/A' ? r.item_desc : null,
        vendorName: r.companyVendor?.company_name ?? null,
        vendorContact: r.companyVendor?.contact_no ?? null,
        inHouse: r.companyVendor?.in_house === true,
        estimatedDate: r.estimated_completion_date ?? null,
        completedDate: r.completion_date ?? null,
        completed: r.is_completed === true,
      }));
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export function useNoOfBoxes(vendorId: number, leadId: number, instanceId: number | null) {
  return useQuery({
    queryKey: ['staff-lead-boxes', vendorId, leadId, instanceId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data?: { no_of_boxes?: number | null } | null }>(
        `/leads/production/post-production/vendorId/${vendorId}/leadId/${leadId}/get-no-of-boxes`,
        { params: instanceId != null ? { instance_id: instanceId } : undefined },
      );
      return data.data?.no_of_boxes ?? null;
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export function useClientRequiredDate(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-required-date', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data?: { client_required_order_login_complition_date?: string | null };
      }>(`/leads/vendorId/${vendorId}/leadId/${leadId}/client-required-completion-date`);
      return data.data?.client_required_order_login_complition_date ?? null;
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

// ─── Phase 3 stages (Site Readiness → Servicing) ────────────────────────────

const INST = '/leads/installation';

/** GET returning `data` as-is; a 404 (nothing saved yet) resolves to null. */
function useLeadGet<T>(key: string, url: string, enabled = true) {
  return useQuery({
    queryKey: ['staff-lead-get', key, url],
    queryFn: async (): Promise<T | null> => {
      try {
        const { data } = await apiClient.get<{ data?: T }>(url);
        return data.data ?? null;
      } catch (e) {
        if ((e as { response?: { status?: number } }).response?.status === 404) return null;
        throw e;
      }
    },
    enabled,
    staleTime: STALE,
  });
}

export interface SiteReadinessItem {
  key: string;
  label: string;
  value: boolean | null;
  remark: string | null;
  byClient: boolean;
}

export function useSiteReadiness(vendorId: number, leadId: number, accountId: number | null) {
  return useQuery({
    queryKey: ['staff-lead-site-readiness', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data?: {
          questions?: { key: string; label: string; sort_order?: number }[];
          records?: {
            type: string;
            value: boolean | null;
            remark?: string | null;
            updated_by_client?: boolean;
          }[];
        };
      }>(`${INST}/site-readiness/vendorId/${vendorId}/all`, {
        params: { leadId, accountId: accountId ?? undefined },
      });
      const questions = [...(data.data?.questions ?? [])].sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
      );
      const records = data.data?.records ?? [];
      return questions.map((q): SiteReadinessItem => {
        const r = records.find((x) => x.type === q.key);
        return {
          key: q.key,
          label: q.label,
          value: r?.value ?? null,
          remark: r?.remark ?? null,
          byClient: r?.updated_by_client === true,
        };
      });
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export interface DispatchPlanningInfo {
  required_date_for_dispatch: string | null;
  onsite_contact_person_name: string | null;
  onsite_contact_person_number: string | null;
  alt_onsite_contact_person_name: string | null;
  alt_onsite_contact_person_number: string | null;
  material_lift_availability: boolean | null;
  material_lift_size: string | null;
  vehicle_approachability_for_dispatch: boolean | null;
  dispatch_planning_remark: string | null;
}

export const useDispatchPlanningInfo = (vendorId: number, leadId: number) =>
  useLeadGet<DispatchPlanningInfo>(
    'dp-info',
    `${INST}/dispatch-planning/info/vendorId/${vendorId}/leadId/${leadId}`,
  );

export function useDispatchPlanningPayment(vendorId: number, leadId: number) {
  const q = useLeadGet<{
    payment?: {
      amount?: number | null;
      payment_date?: string | null;
      payment_text?: string | null;
      document?: RawDoc | null;
    } | null;
  }>('dp-payment', `${INST}/dispatch-planning/payment/vendorId/${vendorId}/leadId/${leadId}`);
  const p = q.data?.payment;
  return {
    ...q,
    payment: p
      ? {
          amount: p.amount ?? null,
          date: p.payment_date ?? null,
          text: p.payment_text ?? null,
          file: p.document ? toFile(p.document) : null,
        }
      : null,
  };
}

export const usePendingProjectAmount = (vendorId: number, leadId: number) =>
  useLeadGet<{ pending_amount?: number | null }>(
    'dp-pending',
    `${INST}/dispatch-planning/pending-project-amount/vendorId/${vendorId}/leadId/${leadId}`,
  );

export const useDispatchDetails = (vendorId: number, leadId: number) =>
  useLeadGet<{
    dispatch_date?: string | null;
    driver_name?: string | null;
    driver_number?: string | null;
    vehicle_no?: string | null;
    dispatch_remark?: string | null;
  }>('dispatch', `${INST}/dispatch/vendor/${vendorId}/lead/${leadId}/dispatch-details`);

export const useUnderInstallation = (vendorId: number, leadId: number) =>
  useLeadGet<{
    actual_installation_start_date?: string | null;
    expected_installation_end_date?: string | null;
    is_carcass_installation_completed?: boolean | null;
    carcass_installation_completion_date?: string | null;
    is_shutter_installation_completed?: boolean | null;
    shutter_installation_completion_date?: string | null;
  }>(
    'under-installation',
    `${INST}/under-installation/vendorId/${vendorId}/leadId/${leadId}/some_under_installation_details`,
  );

export const useInstallers = (vendorId: number, leadId: number) =>
  useLeadGet<
    {
      mapping_id: number;
      installer_name: string;
      contact_number: string | null;
      status: string;
      assigned_by: string | null;
      assigned_date: string | null;
    }[]
  >('installers', `${INST}/under-installation/vendorId/${vendorId}/leadId/${leadId}/installers`);

export interface MiscEntry {
  id: number;
  type: string | null;
  problem: string | null;
  material: string | null;
  quantity: number | null;
  cost: number | null;
  remark: string | null;
  solution: string | null;
  approved: boolean | null;
  rejection: string | null;
  expectedReady: string | null;
  requiredDelivery: string | null;
  resolved: boolean;
  resolvedAt: string | null;
  returned: boolean;
  teams: string[];
  by: string | null;
  createdAt: string | null;
  files: LeadFile[];
}

export function useMiscEntries(vendorId: number, leadId: number, enabled = true) {
  return useQuery({
    queryKey: ['staff-lead-misc', vendorId, leadId],
    queryFn: async () => {
      type Raw = {
        id: number;
        type?: { name?: string | null } | null;
        problem_description?: string | null;
        reorder_material_details?: string | null;
        quantity?: number | null;
        cost?: number | null;
        supervisor_remark?: string | null;
        solution?: string | null;
        misc_approved?: boolean | null;
        exp_of_rejection?: string | null;
        expected_ready_date?: string | null;
        required_delivery_date?: string | null;
        is_resolved?: boolean;
        resolved_at?: string | null;
        is_returned?: boolean;
        created_at?: string | null;
        created_user?: { user_name?: string | null } | null;
        teams?: ({ name?: string | null; team?: { name?: string | null } | null } | string)[];
        documents?: {
          document_id: number;
          original_name: string;
          signed_url?: string | null;
          created_at?: string | null;
        }[];
      };
      const { data } = await apiClient.get<{ data?: Raw[] }>(
        `${INST}/under-installation/vendorId/${vendorId}/leadId/${leadId}/get-all`,
      );
      return (data.data ?? []).map((m): MiscEntry => ({
        id: m.id,
        type: m.type?.name ?? null,
        problem: m.problem_description ?? null,
        material: m.reorder_material_details ?? null,
        quantity: m.quantity ?? null,
        cost: m.cost ?? null,
        remark: m.supervisor_remark ?? null,
        solution: m.solution ?? null,
        approved: m.misc_approved ?? null,
        rejection: m.exp_of_rejection ?? null,
        expectedReady: m.expected_ready_date ?? null,
        requiredDelivery: m.required_delivery_date ?? null,
        resolved: m.is_resolved === true,
        resolvedAt: m.resolved_at ?? null,
        returned: m.is_returned === true,
        teams: (m.teams ?? [])
          .map((x) => (typeof x === 'string' ? x : (x.team?.name ?? x.name ?? null)))
          .filter((x): x is string => !!x),
        by: m.created_user?.user_name ?? null,
        createdAt: m.created_at ?? null,
        files: (m.documents ?? []).map((d) => ({
          id: d.document_id,
          name: d.original_name,
          url: d.signed_url ?? null,
          createdAt: d.created_at ?? null,
        })),
      }));
    },
    enabled: enabled && !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export interface IssueLog {
  id: number;
  description: string | null;
  impact: string | null;
  types: string[];
  teams: string[];
  by: string | null;
  createdAt: string | null;
}

export function useIssueLogs(vendorId: number, leadId: number, enabled = true) {
  return useQuery({
    queryKey: ['staff-lead-issue-logs', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data?: {
          id: number;
          issue_description?: string | null;
          issue_impact?: string | null;
          created_at?: string | null;
          createdBy?: { user_name?: string | null } | null;
          issueTypes?: { type?: { name?: string | null } | null }[];
          responsibleTeams?: { team?: { name?: string | null } | null }[];
        }[];
      }>(`${INST}/under-installation/issue-log/vendor/${vendorId}/lead/${leadId}`);
      return (data.data ?? []).map((l): IssueLog => ({
        id: l.id,
        description: l.issue_description ?? null,
        impact: l.issue_impact ?? null,
        types: (l.issueTypes ?? []).map((x) => x.type?.name).filter((x): x is string => !!x),
        teams: (l.responsibleTeams ?? []).map((x) => x.team?.name).filter((x): x is string => !!x),
        by: l.createdBy?.user_name ?? null,
        createdAt: l.created_at ?? null,
      }));
    },
    enabled: enabled && !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export function useUsableHandover(vendorId: number, leadId: number, enabled = true) {
  const q = useLeadGet<{
    pending_work_details?: string | null;
    pending_work_answer?: string | null;
    usable_handover_completed?: boolean;
    usable_handover_completed_at?: string | null;
    usable_handover_client_confirmed?: boolean;
    usable_handover_client_confirmed_at?: string | null;
    is_furnixcrm_app_enabled?: boolean;
    final_site_photos?: RawDoc[];
    handover_documents?: RawDoc[];
  }>('usable-handover', `${INST}/under-installation/${vendorId}/${leadId}`, enabled);
  const d = q.data;
  return {
    ...q,
    handover: d
      ? {
          completed: d.usable_handover_completed === true,
          completedAt: d.usable_handover_completed_at ?? null,
          clientConfirmed: d.usable_handover_client_confirmed === true,
          clientConfirmedAt: d.usable_handover_client_confirmed_at ?? null,
          appEnabled: d.is_furnixcrm_app_enabled === true,
          pendingAnswer: d.pending_work_answer ?? null,
          pendingDetails: d.pending_work_details || null,
          photos: (d.final_site_photos ?? []).map((x) => toFile(x)),
          documents: (d.handover_documents ?? []).map((x) => toFile(x)),
        }
      : null,
  };
}

export interface PartialOrder {
  id: number;
  code: string | null;
  type: string | null;
  source: string | null;
  status: string | null;
  resolved: boolean;
  requiredDate: string | null;
  remarks: string | null;
  by: string | null;
  createdAt: string | null;
  files: LeadFile[];
}

export function usePartialOrders(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-partial-orders', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data?: {
          id: number;
          so_code?: string | null;
          request_source?: string | null;
          status?: string | null;
          is_request_resolved?: boolean;
          required_date?: string | null;
          remarks?: string | null;
          created_at?: string | null;
          requestType?: { type?: string | null } | null;
          createdBy?: { user_name?: string | null } | null;
          documents?: {
            id: number;
            original_name: string;
            signed_url?: string | null;
            created_at?: string | null;
          }[];
        }[];
      }>(`/leads/small-order-requests/vendor/${vendorId}/lead/${leadId}`);
      return (data.data ?? []).map((r): PartialOrder => ({
        id: r.id,
        code: r.so_code ?? null,
        type: r.requestType?.type ?? null,
        source: r.request_source ?? null,
        status: r.status ?? null,
        resolved: r.is_request_resolved === true,
        requiredDate: r.required_date ?? null,
        remarks: r.remarks ?? null,
        by: r.createdBy?.user_name ?? null,
        createdAt: r.created_at ?? null,
        files: (r.documents ?? []).map((d) => ({
          id: d.id,
          name: d.original_name,
          url: d.signed_url ?? null,
          createdAt: d.created_at ?? null,
        })),
      }));
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export function useFinalHandoverDocs(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-final-handover-docs', vendorId, leadId],
    queryFn: async () => {
      const [main, amc] = await Promise.all([
        apiClient.get<{ data?: (RawDoc & { doc_type_tag?: string | null })[] }>(
          `${INST}/final-handover/vendorId/${vendorId}/leadId/${leadId}/documents`,
        ),
        apiClient
          .get<{ data?: RawDoc[] }>(
            `${INST}/servicing/vendorId/${vendorId}/leadId/${leadId}/documents`,
          )
          .catch(() => ({ data: { data: [] as RawDoc[] } })),
      ]);
      const docs = main.data.data ?? [];
      const byTag = (tag: string) =>
        docs.filter((d) => d.doc_type_tag === tag).map((d) => toFile(d));
      return {
        finalSitePhotos: byTag('Type 27'),
        warrantyCard: byTag('Type 28'),
        handoverBooklet: byTag('Type 29'),
        handoverForm: byTag('Type 30'),
        qcDocuments: byTag('Type 31'),
        amcContract: (amc.data.data ?? []).map((d) => toFile(d)),
      };
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}

export const usePendingWorkTasks = (vendorId: number, leadId: number, enabled = true) =>
  useLeadGet<
    { id: number; status?: string | null; due_date?: string | null; remark?: string | null }[]
  >(
    'pending-work',
    `${INST}/dispatch/vendorId/${vendorId}/leadId/${leadId}/pending-work-tasks`,
    enabled,
  );

export interface ServiceSchedule {
  id: number;
  no: number;
  type: 'free' | 'amc' | string;
  scheduledFor: string | null;
  originalFor: string | null;
  status: string;
  rescheduled: boolean;
  completedBy: string | null;
  completedAt: string | null;
  completionRemark: string | null;
  rejectionRemark: string | null;
  closureReason: string | null;
  files: LeadFile[];
}

export function useServiceSchedules(vendorId: number, leadId: number) {
  return useQuery({
    queryKey: ['staff-lead-schedules', vendorId, leadId],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data?: {
          id: number;
          service_no: number;
          service_type: string;
          scheduled_for?: string | null;
          original_scheduled_for?: string | null;
          status: string;
          rescheduled_once?: boolean;
          completed_at?: string | null;
          completion_remark?: string | null;
          rejection_remark?: string | null;
          closure_reason?: string | null;
          completedBy?: { user_name?: string | null } | null;
          completionDocuments?: RawDoc[];
        }[];
      }>(`${INST}/servicing/vendorId/${vendorId}/leadId/${leadId}/schedules`);
      return (data.data ?? []).map((s): ServiceSchedule => ({
        id: s.id,
        no: s.service_no,
        type: s.service_type,
        scheduledFor: s.scheduled_for ?? null,
        originalFor: s.original_scheduled_for ?? null,
        status: s.status,
        rescheduled: s.rescheduled_once === true,
        completedBy: s.completedBy?.user_name ?? null,
        completedAt: s.completed_at ?? null,
        completionRemark: s.completion_remark ?? null,
        rejectionRemark: s.rejection_remark ?? null,
        closureReason: s.closure_reason ?? null,
        files: (s.completionDocuments ?? []).map((d) => toFile(d)),
      }));
    },
    enabled: !!vendorId && !!leadId,
    staleTime: STALE,
  });
}
