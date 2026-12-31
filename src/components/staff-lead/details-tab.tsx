import { useMemo, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { G, Glyph, type Hue } from '@/components/staff-modules';
import {
  type LeadFile,
  type StaffLead,
  stageFiles,
  useBookingDetails,
  useDesignDocs,
  useDesignMeetings,
  useLeadDocuments,
  useSiteMeasurement,
} from '@/lib/staff-lead-details-api';
import { type StaffTheme } from '@/lib/staff-theme';

import {
  ClientApprovalPanel,
  ClientDocsPanel,
  FinalMeasurementPanel,
  OrderLoginPanel,
  ProductionPanel,
  ReadyToDispatchPanel,
  TechCheckPanel,
} from './stages-project-production';
import {
  DispatchPanel,
  DispatchPlanningPanel,
  FinalHandoverPanel,
  ServicingPanel,
  SiteReadinessPanel,
  UnderInstallationPanel,
} from './stages-installation';
import {
  AccordionHeader,
  Card,
  Chips,
  cleanName,
  cleanText,
  Empty,
  Field,
  FileList,
  fmtDate,
  fmtDateTime,
  GroupSwitcher,
  hueOf,
  ICON,
  Loading,
  Muted,
  type OpenFile,
  Person,
  RoundBadge,
  rupees,
  StatGrid,
  SubTabs,
} from './ui';

// The web's "Lead Details" tab (lead-details-grouped.tsx): stage groups
// (Leads › Project › Production › Installation › Servicing), each stage with
// its own details, up to the stage the lead is in now.

export type StageId =
  | 'details'
  | 'measurement'
  | 'designing'
  | 'booking'
  | 'finalMeasurement'
  | 'clientdocumentation'
  | 'clientApproval'
  | 'techcheck'
  | 'orderLogin'
  | 'production'
  | 'readyToDispatch'
  | 'siteReadiness'
  | 'dispatchPlanning'
  | 'dispatch'
  | 'underInstallation'
  | 'finalHandover'
  | 'servicing';

type GroupKey = 'leads' | 'project' | 'production' | 'installation' | 'servicing';

interface StageDef {
  id: StageId;
  title: string;
  group: GroupKey;
}

const STAGES: StageDef[] = [
  { id: 'details', title: 'Lead Details', group: 'leads' },
  { id: 'measurement', title: 'Site Measurement', group: 'leads' },
  { id: 'designing', title: 'Designing', group: 'leads' },
  { id: 'booking', title: 'Booking', group: 'leads' },
  {
    id: 'finalMeasurement',
    title: 'Final Measurement',
    group: 'project',
  },
  { id: 'clientdocumentation', title: 'Client Documentation', group: 'project' },
  { id: 'clientApproval', title: 'Client Approval', group: 'project' },
  { id: 'techcheck', title: 'Tech Check', group: 'production' },
  { id: 'orderLogin', title: 'Order Login', group: 'production' },
  { id: 'production', title: 'Production Stage', group: 'production' },
  { id: 'readyToDispatch', title: 'Ready To Dispatch', group: 'production' },
  { id: 'siteReadiness', title: 'Site Readiness', group: 'installation' },
  { id: 'dispatchPlanning', title: 'Dispatch Planning', group: 'installation' },
  { id: 'dispatch', title: 'Dispatch', group: 'installation' },
  {
    id: 'underInstallation',
    title: 'Under Installation',
    group: 'installation',
  },
  { id: 'finalHandover', title: 'Final Handover', group: 'installation' },
  { id: 'servicing', title: 'Servicing', group: 'servicing' },
];

const GROUPS: { key: GroupKey; title: string; hue: Hue }[] = [
  { key: 'leads', title: 'Leads', hue: 'blue' },
  { key: 'project', title: 'Project', hue: 'violet' },
  { key: 'production', title: 'Production', hue: 'amber' },
  { key: 'installation', title: 'Installation', hue: 'green' },
  { key: 'servicing', title: 'Servicing', hue: 'aqua' },
];

/** Status tag ("Type 1".."Type 17") → the last stage the lead has reached. */
const TAG_STAGE: Record<number, StageId> = {
  1: 'details',
  2: 'measurement',
  3: 'designing',
  4: 'booking',
  5: 'finalMeasurement',
  6: 'clientdocumentation',
  7: 'clientApproval',
  8: 'techcheck',
  9: 'orderLogin',
  10: 'production',
  11: 'readyToDispatch',
  12: 'siteReadiness',
  13: 'dispatchPlanning',
  14: 'dispatch',
  15: 'underInstallation',
  16: 'finalHandover',
  17: 'servicing',
};

const ORDER = STAGES.map((s) => s.id);

/** The stages shown for a lead, with the same rules as the web. */
export function visibleStages(lead: StaffLead, merged: boolean) {
  const tag = Number(String(lead.statusType?.tag ?? '').replace(/\D/g, ''));
  const current: StageId = TAG_STAGE[tag] ?? 'details';
  const maxIndex = ORDER.indexOf(current);
  const isB2b = lead.franchise?.moduled_for_b2b === true;
  const smallOrder = lead.is_small_order_request
    ? new Set<StageId>([
        'details',
        'orderLogin',
        'production',
        'dispatchPlanning',
        'dispatch',
        ...(lead.smallOrderRequest?.request_source === 'final_handover'
          ? (['underInstallation'] as StageId[])
          : []),
      ])
    : null;

  const stages = STAGES.filter((s) => ORDER.indexOf(s.id) <= maxIndex)
    .filter((s) => !(isB2b && s.id === 'measurement'))
    .filter((s) => !(merged && s.id === 'clientApproval'))
    .filter((s) => !smallOrder || smallOrder.has(s.id))
    .map((s) =>
      merged && s.id === 'clientdocumentation' ? { ...s, title: 'Client Docs & Approval' } : s,
    );
  // Merged vendors: a lead in Client Approval opens on the combined stage.
  const currentVisible = stages.some((s) => s.id === current)
    ? current
    : (stages[stages.length - 1]?.id ?? 'details');
  return { stages, current: currentVisible, isB2b };
}

export function DetailsTab({
  t,
  lead,
  vendorId,
  userId,
  merged,
  onOpen,
}: {
  t: StaffTheme;
  lead: StaffLead;
  vendorId: number;
  userId: number;
  merged: boolean;
  onOpen: OpenFile;
}) {
  const { stages, current, isB2b } = useMemo(() => visibleStages(lead, merged), [lead, merged]);
  const currentGroup = (stages.find((s) => s.id === current) ?? stages[0]).group;
  const [group, setGroup] = useState(currentGroup);
  // Stages whose accordion is open; the current stage starts open.
  const [open, setOpen] = useState<StageId[]>([current]);
  const groups = GROUPS.filter((g) => stages.some((s) => s.group === g.key));
  const groupStages = stages.filter((s) => s.group === group);
  const currentIndex = ORDER.indexOf(current);
  const toggle = (id: StageId) =>
    setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  return (
    <View>
      <GroupSwitcher
        t={t}
        groups={groups}
        value={group}
        onChange={(g) => {
          const inGroup = stages.filter((s) => s.group === g);
          const last = inGroup[inGroup.length - 1].id;
          setGroup(g);
          // Open the group's latest stage, like the web.
          setOpen((o) => (o.includes(last) ? o : [...o, last]));
        }}
      />

      {/* One accordion per stage in the group */}
      {groupStages.map((s) => {
        const expanded = open.includes(s.id);
        const done = ORDER.indexOf(s.id) < currentIndex;
        const isCurrent = s.id === current;
        return (
          <View key={s.id} className="mb-2.5">
            <AccordionHeader
              t={t}
              title={s.title}
              subtitle={done ? 'Done' : isCurrent ? 'Current stage' : null}
              subtitleColor={hueOf(t, done ? 'green' : 'amber')}
              expanded={expanded}
              onPress={() => toggle(s.id)}
              leading={
                <RoundBadge t={t} hue={done ? 'green' : 'amber'}>
                  {done ? (
                    <Glyph d={ICON.check} color={hueOf(t, 'green')} size={14} />
                  ) : (
                    <View
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: hueOf(t, 'amber') }}
                    />
                  )}
                </RoundBadge>
              }
            />
            {expanded ? (
              <Animated.View entering={FadeIn.duration(180)} className="mt-2.5">
                <StagePanel
                  t={t}
                  stage={s}
                  lead={lead}
                  vendorId={vendorId}
                  userId={userId}
                  merged={merged}
                  isB2b={isB2b}
                  onOpen={onOpen}
                />
              </Animated.View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function StagePanel({
  t,
  stage,
  lead,
  vendorId,
  userId,
  merged,
  isB2b,
  onOpen,
}: {
  t: StaffTheme;
  stage: StageDef;
  lead: StaffLead;
  vendorId: number;
  userId: number;
  merged: boolean;
  isB2b: boolean;
  onOpen: OpenFile;
}) {
  const common = { t, leadId: lead.id, vendorId, onOpen };
  switch (stage.id) {
    case 'details':
      return <LeadInfoPanel t={t} lead={lead} isB2b={isB2b} onOpen={onOpen} />;
    case 'measurement':
      return <SiteMeasurementPanel t={t} leadId={lead.id} onOpen={onOpen} />;
    case 'designing':
      return (
        <DesigningPanel t={t} leadId={lead.id} vendorId={vendorId} isB2b={isB2b} onOpen={onOpen} />
      );
    case 'booking':
      return <BookingPanel t={t} lead={lead} vendorId={vendorId} onOpen={onOpen} />;
    case 'finalMeasurement':
      return <FinalMeasurementPanel {...common} />;
    case 'clientdocumentation':
      return <ClientDocsPanel {...common} userId={userId} merged={merged} />;
    case 'clientApproval':
      return <ClientApprovalPanel {...common} />;
    case 'techcheck':
      return <TechCheckPanel {...common} userId={userId} />;
    case 'orderLogin':
      return <OrderLoginPanel {...common} />;
    case 'production':
      return <ProductionPanel {...common} />;
    case 'readyToDispatch':
      return <ReadyToDispatchPanel {...common} />;
    case 'siteReadiness':
      return <SiteReadinessPanel {...common} lead={lead} />;
    case 'dispatchPlanning':
      return <DispatchPlanningPanel {...common} />;
    case 'dispatch':
      return <DispatchPanel {...common} />;
    case 'underInstallation':
      return <UnderInstallationPanel {...common} />;
    case 'finalHandover':
      return <FinalHandoverPanel {...common} lead={lead} />;
    case 'servicing':
      return <ServicingPanel {...common} />;
  }
}

// ─── Lead Details ───────────────────────────────────────────────────────────

const unique = (xs: (string | null | undefined)[]) => [
  ...new Set(xs.map((x) => (x ?? '').trim()).filter(Boolean)),
];

function LeadInfoPanel({
  t,
  lead,
  isB2b,
  onOpen,
}: {
  t: StaffTheme;
  lead: StaffLead;
  isB2b: boolean;
  onOpen: OpenFile;
}) {
  const name = [lead.firstname, lead.lastname].filter(Boolean).join(' ').trim();
  const phone = lead.contact_no
    ? `${lead.country_code ? `${lead.country_code} ` : ''}${lead.contact_no}`
    : null;
  const mapUrl = lead.site_map_link
    ? /^https?:\/\//i.test(lead.site_map_link)
      ? lead.site_map_link
      : `https://${lead.site_map_link}`
    : null;
  const productTypes = unique(
    (lead.productMappings ?? []).map((p) => {
      const raw = String(p.productType?.type ?? '');
      return raw.includes('|') ? raw.split('|').pop() : raw;
    }),
  );
  const structures = unique(
    (lead.leadProductStructureMapping ?? []).map((p) => p.productStructure?.type),
  );
  const designers = unique(
    (lead.assigned_designers_from_mapping ?? []).map((d) => cleanName(d.user_name)),
  );
  const supervisor =
    cleanName(lead.assigned_site_supervisor_from_mapping?.user_name) ??
    cleanName(lead.siteSupervisors?.[0]?.supervisor?.user_name);
  const photos: LeadFile[] = (lead.documents ?? []).map((d) => {
    const raw = d as typeof d & { originalName?: string | null; created_at?: string | null };
    return {
      id: d.id,
      name: d.doc_og_name ?? raw.originalName ?? 'Photo',
      url: d.signedUrl ?? d.signed_url ?? null,
      createdAt: raw.created_at ?? null,
    };
  });
  const remark = lead.designer_remark || lead.remark;

  return (
    <View>
      <View className="mb-3 flex-row items-center px-1">
        <Glyph d={ICON.calendar} color={t.textMuted} size={13} />
        <Text className="ml-1.5 font-madefor text-[12.5px]" style={{ color: t.textMuted }}>
          Created {fmtDateTime(lead.created_at) ?? '—'}
          {lead.createdBy?.user_name ? ` by ${cleanName(lead.createdBy.user_name)}` : ''}
        </Text>
      </View>

      <Card t={t} title="Product Information" glyph={ICON.sofa} hue="violet">
        <Field t={t} first label="Product Types">
          {productTypes.length ? <Chips t={t} items={productTypes} hue="violet" /> : undefined}
        </Field>
        <Field t={t} label="Product Structures">
          {structures.length ? <Chips t={t} items={structures} hue="aqua" /> : undefined}
        </Field>
      </Card>

      <Card t={t} title="Contact Information" glyph={ICON.phone} hue="green">
        <Field t={t} first label="Full Name" value={name || null} />
        <Field t={t} label="Email" value={lead.email || null} />
        <Field t={t} label="Phone Number" value={phone} />
        <Field t={t} label="Alt. Phone" value={lead.alt_contact_no || null} />
        <Field t={t} label="Site Google Maps Link">
          {mapUrl ? (
            <Pressable
              onPress={() => void Linking.openURL(mapUrl).catch(() => undefined)}
              accessibilityRole="link"
              className="mt-0.5 flex-row items-center active:opacity-60"
            >
              <Text
                className="flex-1 font-madefor-semibold text-[14px]"
                style={{ color: hueOf(t, 'blue') }}
              >
                View on Google Maps
              </Text>
              <Glyph d={G.chevronRight} color={hueOf(t, 'blue')} size={14} />
            </Pressable>
          ) : (
            <Text className="mt-0.5 font-madefor-medium text-[14px]" style={{ color: t.textMuted }}>
              No map link provided
            </Text>
          )}
        </Field>
        {isB2b ? (
          <>
            <Field t={t} label="Source" value={lead.source?.type ?? null} />
            <Field t={t} label="Order Number" value={lead.order_number} />
          </>
        ) : null}
        <Field
          t={t}
          stacked
          label="Site Address"
          value={lead.site_address || 'No address provided'}
        />
        {lead.onsite_contact_person_name ? (
          <Field
            t={t}
            label="On-site Contact"
            value={[lead.onsite_contact_person_name, lead.onsite_contact_person_number]
              .filter(Boolean)
              .join('\n')}
          />
        ) : null}
      </Card>

      {!isB2b ? (
        <Card t={t} title="Project Details" glyph={ICON.building} hue="orange">
          <Field t={t} first label="Architect Name" value={lead.archetech_name} />
          {lead.archetech_number ? (
            <Field t={t} label="Architect Number" value={lead.archetech_number} />
          ) : null}
          <Field t={t} label="Site Type" value={lead.siteType?.type ?? null} />
          <Field t={t} label="Source" value={lead.source?.type ?? null} />
          <Field t={t} label="Priority" value={lead.priority} />
        </Card>
      ) : null}

      <Card t={t} title="Team" glyph={ICON.user} hue="blue">
        <Field t={t} first label="Sales Executive">
          <Person t={t} name={cleanName(lead.assignedTo?.user_name)} hue="blue" />
        </Field>
        <Field t={t} label="Site Measurement">
          <Person
            t={t}
            name={cleanName(lead.assigned_ism_user_from_mapping?.user_name)}
            hue="violet"
          />
        </Field>
        {designers.length ? (
          <Field t={t} label={designers.length > 1 ? 'Designers' : 'Designer'}>
            {designers.map((d) => (
              <Person key={d} t={t} name={d} hue="aqua" />
            ))}
          </Field>
        ) : null}
        <Field t={t} label="Site Supervisor">
          <Person t={t} name={supervisor} hue="amber" />
        </Field>
      </Card>

      {!isB2b ? (
        <Card t={t} title="Additional Information" glyph={ICON.note} hue="amber">
          <Field t={t} first label="Design Remarks">
            <Text
              selectable
              className="mt-0.5 font-madefor text-[14px] leading-[20px]"
              style={{ color: remark ? t.text : t.textMuted }}
            >
              {remark ? cleanText(remark) : 'No remarks provided'}
            </Text>
          </Field>
          <Field t={t} label="Current Site Photos">
            <FileList t={t} files={photos} onOpen={onOpen} empty="No site photos uploaded" />
          </Field>
        </Card>
      ) : null}
    </View>
  );
}

// ─── Site Measurement ───────────────────────────────────────────────────────

function SiteMeasurementPanel({
  t,
  leadId,
  onOpen,
}: {
  t: StaffTheme;
  leadId: number;
  onOpen: OpenFile;
}) {
  const q = useSiteMeasurement(leadId);
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError || !q.data)
    return <Empty t={t} title="Couldn’t load site measurement" onRetry={() => void q.refetch()} />;
  const d = q.data;
  return (
    <View>
      <Card t={t} title="Measurement Documents" glyph={ICON.ruler} hue="violet">
        <FileList t={t} files={d.documents} onOpen={onOpen} empty="No measurement documents." />
      </Card>
      <Card t={t} title="Current Site Photos" glyph={ICON.image} hue="blue">
        <FileList t={t} files={d.photos} onOpen={onOpen} empty="No site photos uploaded." />
      </Card>
      <Card t={t} title="Payment Info" glyph={ICON.rupee} hue="green">
        {d.payment ? (
          <>
            <Field t={t} first label="Amount" value={rupees(d.payment.amount)} />
            <Field t={t} label="Date" value={fmtDate(d.payment.date)} />
            <Field t={t} stacked label="Description" value={d.payment.text} />
          </>
        ) : (
          <Muted t={t}>No payment recorded at this stage.</Muted>
        )}
        {d.paymentImages.length ? (
          <Field t={t} label="Payment Images">
            <FileList t={t} files={d.paymentImages} onOpen={onOpen} />
          </Field>
        ) : null}
      </Card>
    </View>
  );
}

// ─── Designing ──────────────────────────────────────────────────────────────

type DesignTab = 'quotation' | 'meetings' | 'designs';

function DesigningPanel({
  t,
  leadId,
  vendorId,
  isB2b,
  onOpen,
}: {
  t: StaffTheme;
  leadId: number;
  vendorId: number;
  isB2b: boolean;
  onOpen: OpenFile;
}) {
  const [tab, setTab] = useState<DesignTab>('quotation');
  const quotation = useDesignDocs(vendorId, leadId, 'design-quotation-documents');
  const designs = useDesignDocs(vendorId, leadId, 'design-stage1-documents');
  const meetings = useDesignMeetings(vendorId, leadId);

  const tabs: { key: DesignTab; label: string; count?: number }[] = [
    { key: 'quotation', label: 'Quotation', count: quotation.data?.length },
    ...(!isB2b
      ? [{ key: 'meetings' as const, label: 'Meetings', count: meetings.data?.length }]
      : []),
    { key: 'designs', label: 'Designs', count: designs.data?.length },
  ];

  const q = tab === 'quotation' ? quotation : tab === 'designs' ? designs : meetings;

  return (
    <View>
      <SubTabs t={t} tabs={tabs} value={tab} onChange={setTab} />
      {q.isLoading ? (
        <Loading t={t} />
      ) : q.isError ? (
        <Empty t={t} title="Couldn’t load this section" onRetry={() => void q.refetch()} />
      ) : tab === 'meetings' ? (
        meetings.data?.length ? (
          meetings.data.map((m) => (
            <Card
              key={m.id}
              t={t}
              title={fmtDate(m.date) ?? 'Meeting'}
              glyph={ICON.calendar}
              hue="violet"
            >
              <Field t={t} first stacked label="Description" value={m.description} />
              {m.files.length ? (
                <Field t={t} label="Files">
                  <FileList t={t} files={m.files} onOpen={onOpen} />
                </Field>
              ) : null}
            </Card>
          ))
        ) : (
          <Empty t={t} glyph={ICON.calendar} title="No meetings yet" />
        )
      ) : (
        <Card
          t={t}
          title={tab === 'quotation' ? 'Quotation Documents' : 'Design Documents'}
          glyph={tab === 'quotation' ? ICON.rupee : ICON.palette}
          hue={tab === 'quotation' ? 'green' : 'orange'}
        >
          <FileList
            t={t}
            files={(tab === 'quotation' ? quotation.data : designs.data) ?? []}
            onOpen={onOpen}
            empty={tab === 'quotation' ? 'No quotation uploaded.' : 'No designs uploaded.'}
          />
        </Card>
      )}
    </View>
  );
}

// ─── Booking ────────────────────────────────────────────────────────────────

function BookingPanel({
  t,
  lead,
  vendorId,
  onOpen,
}: {
  t: StaffTheme;
  lead: StaffLead;
  vendorId: number;
  onOpen: OpenFile;
}) {
  const q = useBookingDetails(vendorId, lead.id);
  const docs = useLeadDocuments(vendorId, lead.id);
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError || !q.data)
    return <Empty t={t} title="Couldn’t load booking details" onRetry={() => void q.refetch()} />;
  const d = q.data;
  const supervisor = d.supervisors.find((s) => s.status === 'active') ?? d.supervisors[0];
  // Everything uploaded at booking (site photos, designs, booking documents).
  const bookingFiles = stageFiles(docs.data?.find((s) => s.stageId === 'bookingDone'));
  const files = bookingFiles.length ? bookingFiles : d.documents;

  return (
    <View>
      <StatGrid
        t={t}
        items={[
          { label: 'MRP Value', value: rupees(d.mrpValue), hue: 'violet' },
          { label: 'Total Booking Value', value: rupees(d.finalBookingAmount), hue: 'blue' },
          { label: 'Booking Amount', value: rupees(d.bookingAmount), hue: 'green' },
        ]}
      />
      <Card t={t} title="Site Supervisor" glyph={ICON.user} hue="amber">
        <View className="pb-2.5">
          <Person t={t} name={cleanName(supervisor?.userName)} hue="amber" />
        </View>
      </Card>
      <Card t={t} title="Booking Documents" glyph={ICON.folder} hue="blue">
        {docs.isLoading ? (
          <Loading t={t} />
        ) : (
          <FileList t={t} files={files} onOpen={onOpen} empty="No booking documents." />
        )}
      </Card>
    </View>
  );
}
