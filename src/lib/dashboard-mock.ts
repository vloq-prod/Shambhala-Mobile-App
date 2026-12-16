import type {
  DashboardData,
  DashboardPayments,
  PaymentReceipt,
  TeamMember,
} from '@/lib/dashboard-api';

// SAMPLE DATA for the demo build (EXPO_PUBLIC_DEMO_MODE) and development
// previews. Same shape as the real dashboard API (dashboard-api.ts).

const team: TeamMember[] = [
  { role: 'Designer', name: 'Riya Kulkarni', phone: '+919876543210' },
  { role: 'Site Supervisor', name: 'Imran Shaikh', phone: '+919812345678' },
];

const allReceipts: PaymentReceipt[] = [
  { id: 5, date: '2027-01-14', amount: 90000, label: 'Additional payment' },
  { id: 4, date: '2026-11-29', amount: 360000, label: 'Dispatch payment' },
  { id: 3, date: '2026-11-09', amount: 160000, label: 'Design approval payment' },
  { id: 2, date: '2026-11-05', amount: 200000, label: 'Design approval payment' },
  { id: 1, date: '2026-09-30', amount: 90000, label: 'Booking amount' },
];

const payments = (receipts: PaymentReceipt[]): DashboardPayments => {
  const paid = receipts.reduce((n, r) => n + r.amount, 0);
  return { booking_value: 900000, paid, remaining: Math.max(0, 900000 - paid), receipts };
};

export type PreviewScenario = 'booking' | 'production' | 'completed';

export const previewScenarios: { key: PreviewScenario; label: string }[] = [
  { key: 'booking', label: 'Just booked' },
  { key: 'production', label: 'In production' },
  { key: 'completed', label: 'Handed over' },
];

const project = {
  id: 128,
  lead_code: 'VLOQ-128',
  name: 'Mehta Residence',
  site_address: 'Plot 301, Sector 28, Pradhikaran, Nigdi, Pune',
};

/** A client's bookings; the dashboard shows tabs only when there are two or more. */
export interface ClientBooking {
  id: number;
  lead_code: string;
  name: string;
}

export type ProjectCount = 1 | 2 | 3 | 4;

// Extra sample bookings (after the main one), each fixed at a preview state.
const extraProjects: { booking: ClientBooking; site_address: string; scenario: PreviewScenario }[] =
  [
    {
      booking: { id: 131, lead_code: 'VLOQ-131', name: 'Mehta Farmhouse' },
      site_address: 'Survey 42, Mulshi Road, Pune',
      scenario: 'booking',
    },
    {
      booking: { id: 142, lead_code: 'VLOQ-142', name: 'Baner Office' },
      site_address: 'Office 604, Baner Road, Pune',
      scenario: 'completed',
    },
    {
      booking: { id: 157, lead_code: 'VLOQ-157', name: 'Lonavala Villa' },
      site_address: 'Villa 9, Tungarli, Lonavala',
      scenario: 'production',
    },
  ];

/**
 * Sample dashboard for one booking. The main project follows the preview
 * scenario; the extra sample projects each stay at a fixed state.
 */
export function mockDashboard(scenario: PreviewScenario, projectId?: number): DashboardData {
  const extra = extraProjects.find((p) => p.booking.id === projectId);
  if (extra) {
    return {
      ...dashboardMock[extra.scenario],
      project: { ...extra.booking, site_address: extra.site_address },
    };
  }
  return dashboardMock[scenario];
}

export function mockBookings(count: ProjectCount): ClientBooking[] {
  const first = { id: project.id, lead_code: project.lead_code, name: project.name };
  return [first, ...extraProjects.slice(0, count - 1).map((p) => p.booking)];
}

export const dashboardMock: Record<PreviewScenario, DashboardData> = {
  booking: {
    project,
    milestones_completed: 1,
    milestones_total: 8,
    completed: false,
    completed_at: null,
    current: {
      key: 'FINAL_MEASUREMENT',
      name: 'Final measurement',
      status: 'IN_PROGRESS',
      description:
        'Our team takes the final site measurements so the designs match your walls exactly.',
      sub_step: null,
      started_at: '2026-11-20',
      expected_date: '2026-11-28',
    },
    next: {
      key: 'CLIENT_APPROVAL',
      name: 'TechCheck & order login',
      status: 'PENDING',
      expected_date: null,
    },
    erd: null,
    prepare: {
      title: 'Keep these details ready',
      points: ['Appliance models and sizes', 'Materials you are arranging yourself'],
    },
    team,
    payments: payments(allReceipts.slice(4)),
  },
  production: {
    project,
    milestones_completed: 3,
    milestones_total: 8,
    completed: false,
    completed_at: null,
    current: {
      key: 'PRODUCTION',
      name: 'Production',
      status: 'IN_PROGRESS',
      description: 'Your furniture is being manufactured at our factory to the approved designs.',
      sub_step: null,
      started_at: '2026-11-12',
      expected_date: '2026-12-18',
    },
    next: { key: 'DISPATCH', name: 'Dispatch', status: 'PENDING', expected_date: '2026-12-22' },
    erd: '2026-12-18',
    actual_ready_date: '2026-12-18',
    prepare: {
      title: 'Prepare your site for delivery',
      points: [
        'Civil, flooring and painting work completed',
        'Electrical and plumbing points in place',
        'Site cleaned and secured',
      ],
    },
    team,
    payments: payments(allReceipts.slice(2)),
  },
  completed: {
    project,
    milestones_completed: 8,
    milestones_total: 8,
    completed: true,
    completed_at: '2027-01-12T10:00:00.000Z',
    current: null,
    next: null,
    erd: null,
    prepare: null,
    team,
    payments: payments(allReceipts),
  },
};
