import { create } from 'zustand';

import {
  complaintError,
  useComplaintListQuery,
  useComplaintMetaQuery,
  useComplaintQuery,
  useComplaintRequests,
} from '@/lib/complaints-api';
import {
  type ClientComplaint,
  type ComplaintMedia,
  type ComplaintProject,
  type ComplaintStatus,
  type Component,
  mockComplaintProjects,
  mockComplaints,
  mockUpi,
  type UpiPayee,
} from '@/lib/complaints-mock';
import { IS_DEMO } from '@/lib/demo';

// Complaints for the client app. Signed-in clients use the CRM's complaint
// workflow through the client complaints API; the demo build uses sample
// complaints whose actions update locally, so the whole journey can be tried.

export { complaintError };

export type NewComplaint = {
  lead_id: number;
  category_id: number;
  category: string;
  instance_id: number | null;
  product: string | null;
  component: Component | null;
  description: string;
  remarks: string | null;
  preferred_visit_date: string | null;
  alternate_mobile: string | null;
  media: ComplaintMedia[];
};

export type QuotationPayment = 'pay_now' | 'at_completion' | null;

export interface ComplaintActions {
  create: (input: NewComplaint) => Promise<ClientComplaint>;
  reply: (id: number, text: string, media: ComplaintMedia[]) => Promise<unknown>;
  approveCharges: (
    id: number,
    chargeId: string,
    preference: 'pay_now' | 'pay_at_visit',
  ) => Promise<unknown>;
  submitPayment: (id: number, chargeId: string, screenshot: ComplaintMedia) => Promise<unknown>;
  acceptQuotation: (id: number, payment: QuotationPayment) => Promise<unknown>;
  rejectQuotation: (id: number, reason: string) => Promise<unknown>;
  giveFeedback: (
    id: number,
    payload:
      | {
          satisfied?: boolean;
          rating?: number;
          remarks: string | null;
          answers?: { question_id: number; star_rating: number }[];
          overall_rating_id?: number;
        }
      | boolean,
    rating?: number,
    remarks?: string | null,
  ) => Promise<unknown>;
  cancel: (id: number, reason: string) => Promise<unknown>;
}

type Loadable = { loading: boolean; error: string | null; refresh: () => void };

/* ---------------------------------- Demo ---------------------------------- */

type DemoState = {
  complaints: ClientComplaint[];
  nextId: number;
  create: (input: NewComplaint) => ClientComplaint;
  reply: (id: number, text: string, media: ComplaintMedia[]) => void;
  approveCharges: (id: number, chargeId: string, preference: 'pay_now' | 'pay_at_visit') => void;
  submitPayment: (id: number, chargeId: string) => void;
  acceptQuotation: (id: number, payment: QuotationPayment) => void;
  rejectQuotation: (id: number, reason: string) => void;
  giveFeedback: (id: number, satisfied: boolean, rating: number, remarks: string | null) => void;
  cancel: (id: number, reason: string) => void;
};

const now = () => new Date().toISOString();

const useDemoStore = create<DemoState>((set, get) => {
  const patch = (id: number, fn: (c: ClientComplaint) => Partial<ClientComplaint>) =>
    set((s) => ({
      complaints: s.complaints.map((c) =>
        c.id === id ? { ...c, ...fn(c), updated_at: now() } : c,
      ),
    }));

  return {
    complaints: mockComplaints,
    nextId: 100,

    create: ({ category_id: _category, instance_id: _instance, ...input }) => {
      const id = get().nextId;
      const project = mockComplaintProjects.find((p) => p.lead_id === input.lead_id);
      const complaint: ClientComplaint = {
        ...input,
        id,
        code: `CMP-${1046 + (id - 100)}`,
        project_name: project?.project_name ?? 'Your project',
        lead_code: project?.lead_code ?? '',
        raised_at: now(),
        updated_at: now(),
        status: 'under_review',
        review: null,
        info_requests: [],
        charges: [],
        visits: [],
        inspection: null,
        quotation: null,
        completion: null,
        feedback: null,
        closed_at: null,
        cancel_reason: null,
      };
      set((s) => ({ complaints: [complaint, ...s.complaints], nextId: id + 1 }));
      return complaint;
    },

    reply: (id, text, media) =>
      patch(id, (c) => ({
        status: 'under_review',
        info_requests: c.info_requests.map((q) =>
          q.reply ? q : { ...q, reply: { at: now(), text, media } },
        ),
      })),

    approveCharges: (id, chargeId, preference) =>
      patch(id, (c) => ({
        // Pay now: waits for the payment. Pay during the visit: the visit gets scheduled.
        status: preference === 'pay_now' ? 'payment_due' : 'visit_pending',
        charges: c.charges.map((x) =>
          x.id === chargeId ? { ...x, approved: true, preference } : x,
        ),
      })),

    submitPayment: (id, chargeId) =>
      patch(id, (c) => ({
        status: c.status === 'payment_due' ? 'under_review' : c.status,
        charges: c.charges.map((x) =>
          x.id === chargeId ? { ...x, payment: { at: now(), status: 'verifying' } } : x,
        ),
      })),

    acceptQuotation: (id, payment) =>
      patch(id, (c) => {
        const q = c.quotation;
        if (!q) return {};
        const charge =
          q.payable > 0
            ? [
                {
                  id: `quote-${q.id}`,
                  kind: 'repair' as const,
                  label: 'Repair charges',
                  amount: q.payable,
                  approved: true,
                  preference:
                    payment === 'pay_now' ? ('pay_now' as const) : ('pay_at_visit' as const),
                  payment: null,
                },
              ]
            : [];
        return {
          status: q.payable > 0 && payment === 'pay_now' ? 'payment_due' : 'work_scheduled',
          quotation: { ...q, status: 'accepted' },
          charges: [...c.charges, ...charge],
        };
      }),

    rejectQuotation: (id, reason) =>
      patch(id, (c) => ({
        status: 'on_hold',
        quotation: c.quotation
          ? { ...c.quotation, status: 'rejected', reject_reason: reason }
          : null,
      })),

    giveFeedback: (id, satisfied, rating, remarks) =>
      patch(id, () => ({
        status: satisfied ? 'closed' : 'reopen_review',
        feedback: { at: now(), satisfied, rating, remarks },
        closed_at: satisfied ? now() : null,
      })),

    cancel: (id, reason) =>
      patch(id, () => ({ status: 'cancelled', cancel_reason: reason, closed_at: now() })),
  };
});

const idle: Loadable = { loading: false, error: null, refresh: () => undefined };
const later = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 450));

function useDemoComplaints() {
  return { complaints: useDemoStore((s) => s.complaints), ...idle };
}

function useDemoComplaint(id: number) {
  return { complaint: useDemoStore((s) => s.complaints.find((c) => c.id === id)), ...idle };
}

function useDemoActions(): ComplaintActions {
  const s = useDemoStore.getState();
  return {
    create: (input) => later(s.create(input)),
    reply: (id, text, media) => later(s.reply(id, text, media)),
    approveCharges: (id, chargeId, pref) => later(s.approveCharges(id, chargeId, pref)),
    submitPayment: (id, chargeId) => later(s.submitPayment(id, chargeId)),
    acceptQuotation: (id, payment) => later(s.acceptQuotation(id, payment)),
    rejectQuotation: (id, reason) => later(s.rejectQuotation(id, reason)),
    giveFeedback: (id, payload, rating = 5, remarks = null) =>
      typeof payload === 'boolean'
        ? later(s.giveFeedback(id, payload, rating, remarks))
        : later(
            s.giveFeedback(
              id,
              payload.satisfied ?? true,
              payload.rating ?? 5,
              payload.remarks ?? null,
            ),
          ),
    cancel: (id, reason) => later(s.cancel(id, reason)),
  };
}

function useDemoProjects() {
  return { projects: mockComplaintProjects, enabled: true, loading: false, error: null };
}

/* ---------------------------------- Live ---------------------------------- */

const errorOf = (q: { error: unknown }) => (q.error ? complaintError(q.error) : null);

function useLiveComplaints() {
  const q = useComplaintListQuery();
  return {
    complaints: q.data ?? [],
    loading: q.isPending && q.fetchStatus !== 'idle',
    error: errorOf(q),
    refresh: () => void q.refetch(),
  };
}

function useLiveComplaint(id: number) {
  const q = useComplaintQuery(id);
  return {
    complaint: q.data,
    loading: q.isPending && q.fetchStatus !== 'idle',
    error: errorOf(q),
    refresh: () => void q.refetch(),
  };
}

function useLiveActions(): ComplaintActions {
  const api = useComplaintRequests();
  return {
    create: (i) =>
      api.create(
        {
          lead_id: i.lead_id,
          category_id: i.category_id,
          instance_id: i.instance_id,
          component: i.component,
          description: i.description,
          remarks: i.remarks,
          preferred_visit_date: i.preferred_visit_date,
          alternate_mobile: i.alternate_mobile,
        },
        i.media,
      ),
    reply: api.reply,
    approveCharges: api.approveCharges,
    submitPayment: api.pay,
    acceptQuotation: api.acceptQuotation,
    rejectQuotation: api.rejectQuotation,
    giveFeedback: (id, payload, rating, remarks) =>
      typeof payload === 'boolean'
        ? api.feedback(id, payload, rating, remarks)
        : api.feedback(id, payload),
    cancel: api.cancel,
  };
}

function useLiveProjects() {
  const q = useComplaintMetaQuery();
  return {
    projects: q.data?.projects ?? [],
    enabled: q.data?.enabled ?? false,
    loading: q.isPending && q.fetchStatus !== 'idle',
    error: errorOf(q),
  };
}

/* ---------------------------------- Hooks --------------------------------- */

/** The client's complaints, newest activity first. */
export const useComplaints: () => { complaints: ClientComplaint[] } & Loadable = IS_DEMO
  ? useDemoComplaints
  : useLiveComplaints;

export const useComplaint: (id: number) => { complaint: ClientComplaint | undefined } & Loadable =
  IS_DEMO ? useDemoComplaint : useLiveComplaint;

export const useComplaintActions: () => ComplaintActions = IS_DEMO
  ? useDemoActions
  : useLiveActions;

/** Bookings the client can raise a complaint for (delivered / handed over). */
export const useComplaintProjects: () => {
  projects: ComplaintProject[];
  /** The client's vendor uses complaints at all. */
  enabled: boolean;
  loading: boolean;
  error: string | null;
} = IS_DEMO ? useDemoProjects : useLiveProjects;

/** Where this complaint's charges are paid (the vendor's UPI ID from the CRM). */
export const payeeOf = (c: ClientComplaint): UpiPayee | null =>
  IS_DEMO ? mockUpi : (c.payee ?? null);

/** A charge the client can pay now by UPI. */
export const payableNow = (c: ClientComplaint) =>
  c.charges.find(
    (x) =>
      x.approved && x.preference === 'pay_now' && (!x.payment || x.payment.status === 'rejected'),
  );

/* ------------------------------ Status wording ----------------------------- */

export type StatusTone = 'action' | 'progress' | 'success' | 'danger' | 'neutral';

export const statusMeta: Record<ComplaintStatus, { label: string; tone: StatusTone }> = {
  under_review: { label: 'Under review', tone: 'neutral' },
  more_info: { label: 'More information required', tone: 'action' },
  not_approved: { label: 'Not approved', tone: 'danger' },
  resolved_remotely: { label: 'Resolved remotely', tone: 'success' },
  visit_pending: { label: 'Visit being scheduled', tone: 'progress' },
  charges_approval: { label: 'Approve visit charges', tone: 'action' },
  payment_due: { label: 'Payment due', tone: 'action' },
  visit_scheduled: { label: 'Visit scheduled', tone: 'progress' },
  inspection_done: { label: 'Inspection done', tone: 'progress' },
  quotation_shared: { label: 'Quotation shared', tone: 'action' },
  work_scheduled: { label: 'Work scheduled', tone: 'progress' },
  work_in_progress: { label: 'Work in progress', tone: 'progress' },
  feedback_due: { label: 'Work completed', tone: 'action' },
  closing: { label: 'Resolved', tone: 'success' },
  reopen_review: { label: 'Under review', tone: 'neutral' },
  on_hold: { label: 'On hold', tone: 'neutral' },
  closed: { label: 'Complaint closed', tone: 'success' },
  cancelled: { label: 'Withdrawn', tone: 'neutral' },
};

export const toneColors: Record<StatusTone, { bg: string; fg: string; dot: string }> = {
  action: { bg: '#FDE9DF', fg: '#B9441A', dot: '#E25827' },
  progress: { bg: '#E6EEF9', fg: '#1E4E8C', dot: '#3B82F6' },
  success: { bg: '#DCFCE7', fg: '#15803D', dot: '#22C55E' },
  danger: { bg: '#FEE2E2', fg: '#B91C1C', dot: '#EF4444' },
  neutral: { bg: 'rgba(73,54,48,0.08)', fg: '#5B4740', dot: '#8C7B74' },
};

/** Status wording; charges waiting on a quotation read differently from visit charges. */
export function statusLabel(c: ClientComplaint) {
  if (c.status === 'charges_approval' && c.charges.some((x) => !x.approved && x.kind === 'repair'))
    return 'Approve charges';
  return statusMeta[c.status].label;
}

const CLOSED: ComplaintStatus[] = ['closed', 'cancelled', 'not_approved', 'resolved_remotely'];
export const isOpen = (c: ClientComplaint) => !CLOSED.includes(c.status);

/** The one thing the client needs to do now, if anything. */
export function pendingAction(c: ClientComplaint) {
  switch (c.status) {
    case 'more_info':
      return 'Share the details requested';
    case 'charges_approval':
      return c.charges.some((x) => !x.approved && x.kind === 'repair')
        ? 'Approve the repair charges'
        : 'Approve the visit charges';
    case 'payment_due':
      return 'Complete the payment';
    case 'work_scheduled':
    case 'work_in_progress':
      return payableNow(c) ? 'Complete the payment' : null;
    case 'quotation_shared':
      return 'Review the quotation';
    case 'feedback_due':
      return 'Confirm the work and rate us';
    default:
      return null;
  }
}

/** Client-facing journey: the main steps, with the current one highlighted. */
export function journeyOf(c: ClientComplaint) {
  const visited = c.visits.length > 0;
  const steps: {
    key: string;
    label: string;
    detail: string | null;
    state: 'done' | 'current' | 'upcoming';
  }[] = [];
  const push = (key: string, label: string, done: boolean, detail: string | null = null) =>
    steps.push({ key, label, detail, state: done ? 'done' : 'upcoming' });

  push('registered', 'Complaint registered', true, c.raised_at);
  const reviewDone = !!c.review && c.review.outcome !== 'more_info';
  push(
    'reviewed',
    reviewDone ? 'Reviewed by our team' : 'Under review',
    reviewDone,
    c.review?.at ?? null,
  );

  if (
    c.review?.outcome === 'not_approved' ||
    c.review?.outcome === 'remote' ||
    c.status === 'cancelled'
  ) {
    push('closed', c.status === 'cancelled' ? 'Withdrawn' : 'Closed', true, c.closed_at);
  } else {
    push(
      'visit',
      'Site visit',
      visited && c.visits.some((v) => v.status === 'completed'),
      c.visits[0]?.at ?? null,
    );
    push('inspection', 'Inspection report', !!c.inspection, c.inspection?.at ?? null);
    if (c.quotation)
      push('quotation', 'Quotation', c.quotation.status === 'accepted', c.quotation.shared_at);
    push('work', 'Work completed', !!c.completion, c.completion?.at ?? null);
    const confirmed =
      c.status === 'closing' ||
      c.status === 'closed' ||
      !!c.feedback ||
      !!c.detailed_feedback;
    push(
      'confirmation',
      'Client confirmation',
      confirmed,
      c.feedback?.at ?? c.detailed_feedback?.submitted_at ?? null,
    );
    push('closed', 'Complaint closed', c.status === 'closed', c.closed_at);
  }

  const firstOpen = steps.findIndex((s) => s.state !== 'done');
  if (firstOpen >= 0) steps[firstOpen].state = 'current';
  return steps;
}

/** upi://pay link (opens the client's UPI app; also encoded in the QR). */
export function upiLink(payee: { vpa: string; name: string }, amount: number, note: string) {
  const q = new URLSearchParams({
    pa: payee.vpa,
    pn: payee.name,
    am: amount.toFixed(2),
    cu: 'INR',
    tn: note.slice(0, 50),
  });
  return `upi://pay?${q.toString()}`;
}
