import type {
  BookingConfirmation,
  ClientApprovalSummary,
  ClientProject,
  CurrentStage,
  FinalMeasurementSummary,
  ProjectTrackerData,
  StageKey,
  StageStatus,
  TrackerDocument,
  TrackerStage,
  TrackerUpdate,
} from '@/lib/projects-api';

// SAMPLE DATA for the demo build (EXPO_PUBLIC_DEMO_MODE): the Project tab,
// its tracker and the Booking / Final measurement / Client approval screens.
// Same shape as the real tracker API (projects-api.ts). The bookings match
// the ones on the demo Home dashboard (dashboard-mock.ts).

const img = (id: string) => `https://images.unsplash.com/${id}?w=1200`;
const PDF_A = 'https://pdfobject.com/pdf/sample.pdf';
const PDF_B = 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf';

const doc = (
  id: number,
  name: string,
  kind: TrackerDocument['kind'],
  url: string,
  uploaded_at: string,
): TrackerDocument => ({ id, name, kind, url, uploaded_at });

const CLIENT_NAME = 'Kaif Ansari';

type Phase = 'final-measurement' | 'production' | 'on-hold' | 'completed';

interface MockProject {
  project: ClientProject;
  phase: Phase;
  items: string[];
}

const mockProjects: MockProject[] = [
  {
    project: {
      id: 128,
      lead_code: 'VLOQ-128',
      name: 'Mehta Residence',
      site_address: 'Plot 301, Sector 28, Pradhikaran, Nigdi, Pune',
      vendor: { id: 1, vendor_name: 'Shambhala Interiors' },
      stage: 'production-stage',
      product_types: [
        { id: 1, type: 'Kitchen' },
        { id: 2, type: 'Wardrobe' },
      ],
      instance_count: 3,
    },
    phase: 'production',
    items: ['Modular Kitchen', 'Master Bedroom Wardrobe', 'Kids Room Wardrobe'],
  },
  {
    project: {
      id: 131,
      lead_code: 'VLOQ-131',
      name: 'Mehta Farmhouse',
      site_address: 'Survey 42, Mulshi Road, Pune',
      vendor: { id: 1, vendor_name: 'Shambhala Interiors' },
      stage: 'final-site-measurement-stage',
      product_types: [{ id: 1, type: 'Kitchen' }],
      instance_count: 1,
    },
    phase: 'final-measurement',
    items: ['Modular Kitchen'],
  },
  {
    project: {
      id: 142,
      lead_code: 'VLOQ-142',
      name: 'Baner Office',
      site_address: 'Office 604, Baner Road, Pune',
      vendor: { id: 1, vendor_name: 'Shambhala Interiors' },
      stage: 'project-completed',
      product_types: [
        { id: 3, type: 'Storage' },
        { id: 4, type: 'Workstation' },
      ],
      instance_count: 2,
    },
    phase: 'completed',
    items: ['Reception Storage', 'Workstations'],
  },
  {
    project: {
      id: 157,
      lead_code: 'VLOQ-157',
      name: 'Lonavala Villa',
      site_address: 'Villa 9, Tungarli, Lonavala',
      vendor: { id: 1, vendor_name: 'Shambhala Interiors' },
      stage: 'production-stage',
      product_types: [
        { id: 1, type: 'Kitchen' },
        { id: 2, type: 'Wardrobe' },
        { id: 5, type: 'TV Unit' },
      ],
      instance_count: 3,
    },
    phase: 'on-hold',
    items: ['Modular Kitchen', 'Guest Room Wardrobe', 'Living Room TV Unit'],
  },
];

export const demoClientProjects: ClientProject[] = mockProjects.map((p) => p.project);

// Journey stages in order, with sample dates.
const JOURNEY: {
  key: StageKey;
  name: string;
  description: string;
  department: string;
  start: string;
  end: string;
  itemLevel: boolean;
}[] = [
  {
    key: 'BOOKING',
    name: 'Booking confirmed',
    description: 'Your booking and advance are confirmed.',
    department: 'Sales',
    start: '2026-09-28',
    end: '2026-09-30',
    itemLevel: false,
  },
  {
    key: 'FINAL_MEASUREMENT',
    name: 'Final measurement',
    description: 'Our team takes the final site measurements so the designs match your walls exactly.',
    department: 'Site team',
    start: '2026-10-06',
    end: '2026-10-10',
    itemLevel: false,
  },
  {
    key: 'CLIENT_APPROVAL',
    name: 'Design approval',
    description: 'You review the final designs and quotation and approve them for production.',
    department: 'Design team',
    start: '2026-10-14',
    end: '2026-11-05',
    itemLevel: false,
  },
  {
    key: 'PRODUCTION',
    name: 'Production',
    description: 'Your furniture is being manufactured at our factory to the approved designs.',
    department: 'Production',
    start: '2026-11-12',
    end: '2026-12-18',
    itemLevel: true,
  },
  {
    key: 'READY_TO_DISPATCH',
    name: 'Ready to dispatch',
    description: 'Your furniture passes quality checks and is packed for delivery.',
    department: 'Quality team',
    start: '2026-12-18',
    end: '2026-12-20',
    itemLevel: true,
  },
  {
    key: 'DISPATCH',
    name: 'Dispatch',
    description: 'The delivery is planned and your furniture leaves our factory.',
    department: 'Dispatch',
    start: '2026-12-21',
    end: '2026-12-22',
    itemLevel: true,
  },
  {
    key: 'INSTALLATION',
    name: 'Installation',
    description: 'Our installation team fits everything at your site.',
    department: 'Installation team',
    start: '2026-12-24',
    end: '2027-01-06',
    itemLevel: true,
  },
  {
    key: 'HANDOVER',
    name: 'Handover',
    description: 'Final inspection and handover of your finished project.',
    department: 'Site team',
    start: '2027-01-10',
    end: '2027-01-12',
    itemLevel: false,
  },
];

const CURRENT_INDEX: Record<Phase, number> = {
  'final-measurement': 1,
  production: 3,
  'on-hold': 3,
  completed: JOURNEY.length,
};

const iso = (day: string) => `${day}T10:30:00.000Z`;

function buildStages(phase: Phase, items: string[]): TrackerStage[] {
  const currentIndex = CURRENT_INDEX[phase];
  return JOURNEY.map((s, index) => {
    const status: StageStatus =
      index < currentIndex
        ? 'COMPLETED'
        : index === currentIndex
          ? phase === 'on-hold'
            ? 'ON_HOLD'
            : 'IN_PROGRESS'
          : 'PENDING';
    // Production runs a few days late on the on-hold booking.
    const revised = phase === 'on-hold' && index >= currentIndex;
    const latest = revised ? shiftDays(s.end, 7) : s.end;
    return {
      key: s.key,
      name: s.name,
      status,
      started_at: index <= currentIndex && index < JOURNEY.length ? iso(s.start) : null,
      completed_at: status === 'COMPLETED' ? iso(s.end) : null,
      original_expected_date: s.end,
      latest_expected_date: latest,
      revised,
      items: s.itemLevel
        ? items.map((title, i) => ({
            id: i + 1,
            title,
            status:
              status === 'IN_PROGRESS' && i === 0 && items.length > 1
                ? ('COMPLETED' as StageStatus)
                : status,
          }))
        : null,
    };
  });
}

function shiftDays(day: string, days: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const booking = (leadId: number): BookingConfirmation => ({
  confirmed_at: iso('2026-09-30'),
  mrp_value: null,
  total_booking_value: 900000,
  advance_received: 90000,
  advance_received_at: iso('2026-09-30'),
  documents: [
    doc(leadId * 10 + 1, 'Booking form.pdf', 'pdf', PDF_A, iso('2026-09-30')),
    doc(leadId * 10 + 2, 'Advance payment receipt.pdf', 'pdf', PDF_B, iso('2026-09-30')),
    doc(leadId * 10 + 3, 'Site photo - kitchen.jpg', 'image', img('photo-1556911220-bff31c812dba'), iso('2026-09-28')),
  ],
});

const finalMeasurement = (leadId: number): FinalMeasurementSummary => ({
  completed_at: iso('2026-10-10'),
  notes:
    'All walls measured and checked for level. Plumbing point near the sink to be shifted 150 mm left before installation.',
  measurement_documents: [
    doc(leadId * 10 + 4, 'Final measurement sheet.pdf', 'pdf', PDF_A, iso('2026-10-10')),
    doc(leadId * 10 + 5, 'Kitchen wall elevations.pdf', 'pdf', PDF_B, iso('2026-10-10')),
  ],
  site_photos: [
    doc(leadId * 10 + 6, 'Kitchen wall.jpg', 'image', img('photo-1556912173-3bb406ef7e77'), iso('2026-10-09')),
    doc(leadId * 10 + 7, 'Master bedroom.jpg', 'image', img('photo-1505693416388-ac5ce068fe85'), iso('2026-10-09')),
    doc(leadId * 10 + 8, 'Living room.jpg', 'image', img('photo-1586023492125-27b2c045efd7'), iso('2026-10-09')),
  ],
});

const clientApproval = (leadId: number): ClientApprovalSummary => ({
  approved: true,
  stage_reached_at: iso('2026-10-14'),
  ppt_documents: [
    doc(leadId * 10 + 9, 'Design presentation.pdf', 'pdf', PDF_A, iso('2026-10-20')),
    doc(leadId * 100 + 1, 'Kitchen 3D render.jpg', 'image', img('photo-1616486338812-3dadae4b4ace'), iso('2026-10-20')),
  ],
  quote_documents: [doc(leadId * 100 + 2, 'Final quotation.pdf', 'pdf', PDF_B, iso('2026-11-02'))],
});

function buildUpdates(phase: Phase, stages: TrackerStage[]): TrackerUpdate[] {
  const name = (key: StageKey) => stages.find((s) => s.key === key)?.name ?? key;
  const updates: TrackerUpdate[] = [];

  for (const stage of stages) {
    if (!stage.started_at) continue;
    updates.push({
      id: `milestone-${stage.key}`,
      kind: 'MILESTONE',
      stage: stage.key,
      stage_name: stage.name,
      title: `${stage.name} started`,
      description: null,
      at: stage.started_at,
      files: [],
    });
  }

  updates.push(
    {
      id: 'u-booking',
      kind: 'MANUAL',
      stage: 'BOOKING',
      stage_name: name('BOOKING'),
      title: 'Welcome aboard!',
      description: 'Your booking is confirmed. Riya will be your designer for this project.',
      at: iso('2026-09-30'),
      files: [],
    },
    {
      id: 'u-fm',
      kind: 'MANUAL',
      stage: 'FINAL_MEASUREMENT',
      stage_name: name('FINAL_MEASUREMENT'),
      title: 'Site measured',
      description: 'Imran visited the site and took the final measurements. Photos attached.',
      at: iso('2026-10-09'),
      files: [
        { id: 1, name: 'Kitchen wall.jpg', media_type: 'PHOTO', url: img('photo-1556912173-3bb406ef7e77') },
        { id: 2, name: 'Living room.jpg', media_type: 'PHOTO', url: img('photo-1586023492125-27b2c045efd7') },
      ],
    },
  );

  if (CURRENT_INDEX[phase] >= 3) {
    updates.push(
      {
        id: 'u-approval',
        kind: 'MANUAL',
        stage: 'CLIENT_APPROVAL',
        stage_name: name('CLIENT_APPROVAL'),
        title: 'Designs approved',
        description: 'Thank you for approving the final designs and quotation.',
        at: iso('2026-11-05'),
        files: [],
      },
      {
        id: 'u-production',
        kind: 'MANUAL',
        stage: 'PRODUCTION',
        stage_name: name('PRODUCTION'),
        title: 'Cutting done for the kitchen',
        description: 'Panels for your kitchen are cut and edge-banded. Shutters go into pressing next.',
        at: iso('2026-11-26'),
        files: [
          { id: 3, name: 'Factory floor.jpg', media_type: 'PHOTO', url: img('photo-1600585154340-be6161a56a0c') },
        ],
      },
    );
  }

  if (phase === 'on-hold') {
    updates.push({
      id: 'u-hold',
      kind: 'HOLD',
      stage: 'PRODUCTION',
      stage_name: name('PRODUCTION'),
      title: 'Production on hold',
      description: 'Waiting for your confirmation on the TV unit laminate shade.',
      at: iso('2026-12-01'),
      files: [],
    });
  }

  if (phase === 'completed') {
    updates.push({
      id: 'u-handover',
      kind: 'MANUAL',
      stage: 'HANDOVER',
      stage_name: name('HANDOVER'),
      title: 'Project handed over',
      description: 'Everything is installed and inspected. Enjoy your new space!',
      at: iso('2027-01-12'),
      files: [
        { id: 4, name: 'Finished kitchen.jpg', media_type: 'PHOTO', url: img('photo-1556911220-bff31c812dba') },
      ],
    });
  }

  return updates.sort((a, b) => b.at.localeCompare(a.at));
}

function buildTracker(mock: MockProject): ProjectTrackerData {
  const { project, phase, items } = mock;
  const stages = buildStages(phase, items);
  const currentIndex = CURRENT_INDEX[phase];
  const journey = JOURNEY[currentIndex];
  const stage = stages[currentIndex];
  const completed = phase === 'completed';

  const current: CurrentStage | null =
    stage && journey
      ? {
          ...stage,
          description: journey.description,
          department: journey.department,
          remark:
            phase === 'production'
              ? 'Kitchen carcasses are done; wardrobes are in cutting this week.'
              : phase === 'final-measurement'
                ? 'Imran will visit on Saturday, 10 am. Please keep the site open.'
                : null,
          remark_at: iso('2026-12-03'),
          hold:
            phase === 'on-hold'
              ? {
                  status: 'ON_HOLD',
                  reason: 'Waiting for your confirmation on the TV unit laminate shade.',
                  action: 'Please confirm the shade with Riya so production can resume.',
                  resume_date: '2026-12-09',
                  since: iso('2026-12-01'),
                }
              : null,
        }
      : null;

  const updates = buildUpdates(phase, stages);
  const last = stages[stages.length - 1];

  return {
    project: {
      lead_id: project.id,
      lead_code: project.lead_code,
      name: project.name,
      client_name: CLIENT_NAME,
      site_address: project.site_address,
      completed,
      completed_at: completed ? iso('2027-01-12') : null,
      milestones_completed: Math.min(currentIndex, stages.length),
      milestones_total: stages.length,
    },
    expected_completion: {
      original: last.original_expected_date,
      latest: last.latest_expected_date,
    },
    current: completed ? null : current,
    stages,
    booking: booking(project.id),
    final_measurement: currentIndex > 1 ? finalMeasurement(project.id) : null,
    client_approval: currentIndex > 2 ? clientApproval(project.id) : null,
    latest_update: updates.find((u) => u.kind !== 'MILESTONE') ?? null,
  };
}

const find = (leadId: number | undefined) =>
  mockProjects.find((p) => p.project.id === leadId) ?? mockProjects[0];

export function demoProjectTracker(leadId: number | undefined): ProjectTrackerData {
  return buildTracker(find(leadId));
}

export function demoProjectUpdates(leadId: number | undefined): TrackerUpdate[] {
  const mock = find(leadId);
  return buildUpdates(mock.phase, buildStages(mock.phase, mock.items));
}
