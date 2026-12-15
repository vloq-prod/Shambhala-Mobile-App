import type { ImageSource } from 'expo-image';

import { dashboardImages } from '@/constants/dashboard-images';

// Client-facing complaint types and sample data. The CRM's internal workflow
// (24 statuses, HSS approval, procurement, internal remarks) is mapped to the
// few steps a client needs to see.

/** What the client sees as the complaint's status. */
export type ComplaintStatus =
  | 'under_review'
  | 'more_info'
  | 'not_approved'
  | 'resolved_remotely'
  | 'visit_pending'
  | 'charges_approval'
  | 'payment_due'
  | 'visit_scheduled'
  | 'inspection_done'
  | 'quotation_shared'
  | 'work_scheduled'
  | 'work_in_progress'
  | 'feedback_due'
  | 'closing'
  | 'reopen_review'
  | 'on_hold'
  | 'closed'
  | 'cancelled';

export type Component = 'Shutter' | 'Carcass' | 'Hardware' | 'Accessory';
export type VisitType = 'Inspection' | 'Repair' | 'Installation team';

export interface ComplaintMedia {
  id: string;
  kind: 'photo' | 'video';
  source: ImageSource | number;
  /** Picked on this phone, not yet uploaded. */
  mime?: string;
  name?: string;
}

export interface ComplaintFile {
  id: string;
  name: string;
  url: string;
  mime: string;
}

export interface InfoRequest {
  id: string;
  at: string;
  question: string;
  reply: { at: string; text: string; media: ComplaintMedia[] } | null;
}

export interface ComplaintCharge {
  id: string;
  kind: 'visit' | 'repair';
  label: string;
  amount: number;
  /** Client ticked "I approve the charges". */
  approved: boolean;
  preference: 'pay_now' | 'pay_at_visit' | null;
  payment: { at: string; status: 'verifying' | 'verified' | 'rejected'; note?: string } | null;
}

export interface ComplaintVisit {
  id: string;
  type: VisitType;
  at: string;
  /** Planned by day only (no time). */
  all_day?: boolean;
  team: string;
  status: 'scheduled' | 'rescheduled' | 'completed';
}

export interface QuotationItem {
  name: string;
  qty: number;
  amount: number;
}

export interface ComplaintQuotation {
  id: string;
  shared_at: string;
  items: QuotationItem[];
  subtotal: number;
  tax: number;
  warranty_covered: number;
  payable: number;
  status: 'shared' | 'accepted' | 'rejected';
  reject_reason?: string;
  /** The quotation document(s) shared by the team. */
  files?: ComplaintFile[];
}

export interface ComplaintCompletion {
  at: string;
  pending_work: string | null;
  remarks: string;
  media: ComplaintMedia[];
  payment_complete: boolean;
}

export interface ClientComplaint {
  id: number;
  code: string;
  lead_id: number;
  project_name: string;
  lead_code: string;
  category: string;
  product: string | null;
  component: Component | null;
  description: string;
  remarks: string | null;
  preferred_visit_date: string | null;
  alternate_mobile: string | null;
  raised_at: string;
  updated_at: string;
  status: ComplaintStatus;
  media: ComplaintMedia[];
  review: {
    at: string;
    outcome: 'approved' | 'more_info' | 'not_approved' | 'remote';
    remarks: string | null;
    remote_instructions: string | null;
  } | null;
  info_requests: InfoRequest[];
  charges: ComplaintCharge[];
  visits: ComplaintVisit[];
  inspection: { at: string; expected_completion_date: string | null; remarks: string } | null;
  quotation: ComplaintQuotation | null;
  completion: ComplaintCompletion | null;
  feedback: { at: string; satisfied: boolean; rating: number; remarks: string | null } | null;
  feedback_enabled?: boolean;
  feedback_master?: FeedbackMasterConfig;
  detailed_feedback?: DetailedComplaintFeedback | null;
  can_give_feedback?: boolean;
  closed_at: string | null;
  cancel_reason: string | null;
  /** Where charges are paid by UPI (the vendor's UPI ID; null when not set up). */
  payee?: UpiPayee | null;
}

export interface FeedbackMasterRating {
  id: number;
  rating: string;
  satisfaction_level: string;
  score: string;
  numeric_score: number;
}

export interface FeedbackMasterQuestion {
  id: number;
  question: string;
  evaluation_parameter: string;
  sort_order: number;
}

export interface FeedbackMasterConfig {
  enabled: boolean;
  ratings: FeedbackMasterRating[];
  questions: FeedbackMasterQuestion[];
}

export interface DetailedComplaintFeedbackAnswer {
  id: number;
  question_master_id: number | null;
  question_text: string;
  evaluation_parameter: string;
  star_rating: number;
}

export interface DetailedComplaintFeedback {
  id: number;
  overall_rating: string;
  overall_satisfaction_level: string;
  overall_score: string;
  overall_numeric_score: number;
  average_star_rating: number;
  remarks: string | null;
  submitted_at: string;
  answers: DetailedComplaintFeedbackAnswer[];
}

/** Booking details the form fills in automatically (from the CRM). */
export interface ComplaintProject {
  lead_id: number;
  project_name: string;
  lead_code: string;
  client_name: string;
  mobile: string;
  email: string;
  site_address: string;
  map_link: string | null;
  usable_handover: string | null;
  final_handover: string | null;
  alternate_mobile: string | null;
  products: { id: number; name: string; type: string }[];
  /** The vendor's complaint categories. */
  categories: { id: number; name: string }[];
  upi: UpiPayee | null;
  visit_fee: number;
}

/** Where the client pays (the vendor's UPI ID, set in the CRM). */
export interface UpiPayee {
  vpa: string;
  name: string;
}

/* ---------------------------------- Sample --------------------------------- */

const ago = (days: number, hours = 0) =>
  new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString();
const ahead = (days: number, hour = 11) => {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const photo = (id: string, source: ImageSource | number): ComplaintMedia => ({
  id,
  kind: 'photo',
  source,
});

export const mockUpi: UpiPayee = { vpa: 'shambhala@okhdfcbank', name: 'Shambhala Interiors' };

export const mockComplaintProjects: ComplaintProject[] = [
  {
    lead_id: 101,
    project_name: 'Ansari Residence',
    lead_code: 'FURNIXMUMBAI-30',
    client_name: 'Kaif Ansari',
    mobile: '+91 98765 43210',
    email: 'kaif@example.com',
    site_address: 'A-1204, Lodha Splendora, Ghodbunder Road, Thane West 400607',
    map_link: 'https://maps.google.com',
    usable_handover: ago(120),
    final_handover: ago(95),
    alternate_mobile: null,
    products: ['Modular Kitchen', 'Master Bedroom Wardrobe', 'Kids Room Wardrobe', 'TV Unit'].map(
      (name, i) => ({ id: i + 1, name, type: name }),
    ),
    categories: [],
    upi: null,
    visit_fee: 800,
  },
];

export const complaintCategories = [
  'Shutter alignment / gap',
  'Hinge or channel issue',
  'Water damage / swelling',
  'Handle or accessory',
  'Surface / laminate damage',
  'Lighting / profile',
  'Other',
];

for (const p of mockComplaintProjects) {
  p.categories = complaintCategories.map((name, i) => ({ id: i + 1, name }));
  p.upi = mockUpi;
}

const base = {
  lead_id: 101,
  project_name: 'Ansari Residence',
  lead_code: 'FURNIXMUMBAI-30',
  remarks: null,
  alternate_mobile: null,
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
} satisfies Partial<ClientComplaint>;

export const mockComplaints: ClientComplaint[] = [
  {
    ...base,
    id: 6,
    code: 'CMP-1045',
    category: 'Lighting / profile',
    product: 'TV Unit',
    component: 'Accessory',
    description:
      'The LED profile light under the TV unit flickers and switches off after a few minutes.',
    preferred_visit_date: ahead(4),
    raised_at: ago(0, 3),
    updated_at: ago(0, 3),
    status: 'under_review',
    media: [photo('m61', dashboardImages.livingBright)],
  },
  {
    ...base,
    id: 5,
    code: 'CMP-1042',
    category: 'Water damage / swelling',
    product: 'Modular Kitchen',
    component: 'Carcass',
    description: 'The bottom panel of the sink cabinet has swollen near the back.',
    preferred_visit_date: null,
    raised_at: ago(2),
    updated_at: ago(1, 4),
    status: 'more_info',
    media: [photo('m51', dashboardImages.kitchen)],
    review: { at: ago(1, 4), outcome: 'more_info', remarks: null, remote_instructions: null },
    info_requests: [
      {
        id: 'q1',
        at: ago(1, 4),
        question:
          'Please share a close-up photo of the swollen panel and a photo of the sink drain pipe below it. Is there any water leakage at the moment?',
        reply: null,
      },
    ],
  },
  {
    ...base,
    id: 4,
    code: 'CMP-1038',
    category: 'Hinge or channel issue',
    product: 'Master Bedroom Wardrobe',
    component: 'Hardware',
    description: 'Two wardrobe shutters do not close fully; the soft-close hinge seems loose.',
    preferred_visit_date: ahead(3),
    raised_at: ago(4),
    updated_at: ago(0, 6),
    status: 'charges_approval',
    media: [photo('m41', dashboardImages.bedroom)],
    review: {
      at: ago(0, 6),
      outcome: 'approved',
      remarks: 'Our site supervisor will visit to inspect the hinges.',
      remote_instructions: null,
    },
    charges: [
      {
        id: 'c41',
        kind: 'visit',
        label: 'Inspection visit charges',
        amount: 800,
        approved: false,
        preference: null,
        payment: null,
      },
    ],
  },
  {
    ...base,
    id: 3,
    code: 'CMP-1031',
    category: 'Shutter alignment / gap',
    product: 'Kids Room Wardrobe',
    component: 'Shutter',
    description: 'Uneven gap between the two loft shutters.',
    preferred_visit_date: ahead(2),
    raised_at: ago(6),
    updated_at: ago(1),
    status: 'visit_scheduled',
    media: [photo('m31', dashboardImages.bedroom)],
    review: { at: ago(5), outcome: 'approved', remarks: null, remote_instructions: null },
    charges: [
      {
        id: 'c31',
        kind: 'visit',
        label: 'Inspection visit charges',
        amount: 800,
        approved: true,
        preference: 'pay_now',
        payment: { at: ago(4), status: 'verified' },
      },
    ],
    visits: [
      {
        id: 'v31',
        type: 'Inspection',
        at: ahead(2, 11),
        team: 'Rahul Dravid (Site Supervisor)',
        status: 'scheduled',
      },
    ],
  },
  {
    ...base,
    id: 2,
    code: 'CMP-1027',
    category: 'Surface / laminate damage',
    product: 'Modular Kitchen',
    component: 'Shutter',
    description: 'Laminate is peeling off the edge of the tall unit shutter.',
    preferred_visit_date: null,
    raised_at: ago(14),
    updated_at: ago(0, 20),
    status: 'quotation_shared',
    media: [photo('m21', dashboardImages.kitchen)],
    review: { at: ago(13), outcome: 'approved', remarks: null, remote_instructions: null },
    charges: [
      {
        id: 'c21',
        kind: 'visit',
        label: 'Inspection visit charges',
        amount: 800,
        approved: true,
        preference: 'pay_at_visit',
        payment: { at: ago(9), status: 'verified' },
      },
    ],
    visits: [
      {
        id: 'v21',
        type: 'Inspection',
        at: ago(9),
        team: 'Rahul Dravid (Site Supervisor)',
        status: 'completed',
      },
    ],
    inspection: {
      at: ago(8),
      expected_completion_date: ahead(12),
      remarks: 'The tall unit shutter needs a replacement shutter in the same finish.',
    },
    quotation: {
      id: 'q21',
      shared_at: ago(0, 20),
      items: [
        { name: 'Replacement shutter (Matt Ivory, 600 × 2100)', qty: 1, amount: 6400 },
        { name: 'Soft-close hinges', qty: 3, amount: 1350 },
        { name: 'Installation labour', qty: 1, amount: 1200 },
      ],
      subtotal: 8950,
      tax: 1611,
      warranty_covered: 0,
      payable: 10561,
      status: 'shared',
    },
  },
  {
    ...base,
    id: 1,
    code: 'CMP-1019',
    category: 'Handle or accessory',
    product: 'Modular Kitchen',
    component: 'Accessory',
    description: 'The pull-out basket in the corner unit is stuck.',
    preferred_visit_date: null,
    raised_at: ago(21),
    updated_at: ago(0, 30),
    status: 'feedback_due',
    media: [photo('m11', dashboardImages.kitchen)],
    review: { at: ago(20), outcome: 'approved', remarks: null, remote_instructions: null },
    visits: [
      {
        id: 'v11',
        type: 'Repair',
        at: ago(1, 6),
        team: 'Installation team',
        status: 'completed',
      },
    ],
    inspection: {
      at: ago(15),
      expected_completion_date: ago(2),
      remarks: 'The corner basket runner needs replacing. Covered under warranty.',
    },
    completion: {
      at: ago(1, 4),
      pending_work: null,
      remarks: 'Replaced the corner unit runner and aligned the basket. Working smoothly.',
      media: [photo('m12', dashboardImages.kitchen), photo('m13', dashboardImages.livingBright)],
      payment_complete: true,
    },
  },
  {
    ...base,
    id: 0,
    code: 'CMP-0998',
    category: 'Shutter alignment / gap',
    product: 'TV Unit',
    component: 'Shutter',
    description: 'Flap shutter of the TV unit drops slightly when opened.',
    preferred_visit_date: null,
    raised_at: ago(60),
    updated_at: ago(48),
    status: 'closed',
    media: [photo('m01', dashboardImages.livingBright)],
    review: {
      at: ago(59),
      outcome: 'remote',
      remarks: null,
      remote_instructions:
        'Tighten the two screws on the flap stay (left side) a quarter turn with a Phillips screwdriver.',
    },
    feedback: { at: ago(49), satisfied: true, rating: 5, remarks: 'Fixed in two minutes, thanks!' },
    closed_at: ago(48),
  },
  {
    ...base,
    id: -1,
    code: 'CMP-0981',
    category: 'Other',
    product: null,
    component: null,
    description: 'Request to add an extra shelf in the study unit.',
    preferred_visit_date: null,
    raised_at: ago(75),
    updated_at: ago(74),
    status: 'not_approved',
    media: [photo('m02', dashboardImages.livingBright)],
    review: {
      at: ago(74),
      outcome: 'not_approved',
      remarks:
        'This is a new requirement rather than a complaint. Your designer will contact you with a quote.',
      remote_instructions: null,
    },
    closed_at: ago(74),
  },
];
