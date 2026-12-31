import { useState } from 'react';
import { Text, View } from 'react-native';

import { Glyph, type Hue } from '@/components/staff-modules';
import {
  type LeadFile,
  type StaffLead,
  useClientRequiredDate,
  useDispatchDetails,
  useDispatchPlanningInfo,
  useDispatchPlanningPayment,
  useFileEndpoint,
  useFinalHandoverDocs,
  useInstallers,
  useIssueLogs,
  useMiscEntries,
  usePartialOrders,
  usePendingProjectAmount,
  usePendingWorkTasks,
  useServiceSchedules,
  useSiteReadiness,
  useUnderInstallation,
  useUsableHandover,
} from '@/lib/staff-lead-details-api';
import { type StaffTheme, withAlpha } from '@/lib/staff-theme';

import {
  Card,
  Chips,
  cleanName,
  cleanText,
  Empty,
  Field,
  FileList,
  fmtDate,
  fmtDateTime,
  hueOf,
  ICON,
  Loading,
  Muted,
  type OpenFile,
  Person,
  rupees,
  StatGrid,
  StatusBadge,
  SubTabs,
} from './ui';

// Lead details stages from Site Readiness to Servicing, read-only versions of
// the web's SiteReadinessTabs, DispatchPlanningDetails, DispatchTabsWrapper,
// UnderInstallationTabsWrapper, FinalHandoverWrapper and ServicingWrapper.

interface StageProps {
  t: StaffTheme;
  leadId: number;
  vendorId: number;
  onOpen: OpenFile;
}

const INST = '/leads/installation';

function Banner({ t, hue, glyph, text }: { t: StaffTheme; hue: Hue; glyph: string; text: string }) {
  const c = hueOf(t, hue);
  return (
    <View
      className="mb-3 flex-row items-center rounded-2xl px-3.5 py-3"
      style={{ backgroundColor: withAlpha(c, t.isDark ? 0.18 : 0.08) }}
    >
      <Glyph d={glyph} color={c} size={16} />
      <Text
        className="ml-2 flex-1 font-madefor-medium text-[13.5px] leading-[19px]"
        style={{ color: t.text }}
      >
        {text}
      </Text>
    </View>
  );
}

function RequiredDateBanner({
  t,
  vendorId,
  leadId,
}: {
  t: StaffTheme;
  vendorId: number;
  leadId: number;
}) {
  const q = useClientRequiredDate(vendorId, leadId);
  if (!q.data) return null;
  return (
    <Banner
      t={t}
      hue="violet"
      glyph={ICON.calendar}
      text={`Client required delivery date: ${fmtDate(q.data)}`}
    />
  );
}

function FilesCard({
  t,
  title,
  glyph,
  hue,
  files,
  loading,
  onOpen,
  empty,
}: {
  t: StaffTheme;
  title: string;
  glyph: string;
  hue: Hue;
  files: LeadFile[] | undefined;
  loading?: boolean;
  onOpen: OpenFile;
  empty: string;
}) {
  return (
    <Card
      t={t}
      title={title}
      glyph={glyph}
      hue={hue}
      right={
        files?.length ? (
          <Text className="font-madefor-semibold text-[12.5px]" style={{ color: t.textMuted }}>
            {files.length}
          </Text>
        ) : undefined
      }
    >
      {loading ? (
        <Loading t={t} />
      ) : (
        <FileList t={t} files={files ?? []} onOpen={onOpen} empty={empty} />
      )}
    </Card>
  );
}

/** A yes/no answer with a coloured dot. */
function YesNo({ t, value }: { t: StaffTheme; value: boolean | null }) {
  if (value == null)
    return (
      <Text className="font-madefor-medium text-[14px]" style={{ color: t.textMuted }}>
        Not answered
      </Text>
    );
  const c = hueOf(t, value ? 'green' : 'orange');
  return (
    <View className="flex-row items-center">
      <View className="mr-1.5 h-2 w-2 rounded-full" style={{ backgroundColor: c }} />
      <Text className="font-madefor-semibold text-[14px]" style={{ color: c }}>
        {value ? 'Yes' : 'No'}
      </Text>
    </View>
  );
}

// ─── Site Readiness ─────────────────────────────────────────────────────────

export function SiteReadinessPanel({
  t,
  leadId,
  vendorId,
  onOpen,
  lead,
}: StageProps & { lead: StaffLead }) {
  const [tab, setTab] = useState<'checklist' | 'photos'>('checklist');
  const q = useSiteReadiness(vendorId, leadId, lead.account_id);
  const photos = useFileEndpoint(
    'site-readiness-photos',
    `${INST}/site-readiness/vendorId/${vendorId}/leadId/${leadId}/current-site-photos`,
  );
  const items = q.data ?? [];
  const ready = items.filter((i) => i.value === true).length;

  return (
    <View>
      <RequiredDateBanner t={t} vendorId={vendorId} leadId={leadId} />
      <SubTabs
        t={t}
        tabs={[
          { key: 'checklist', label: 'Checklist', count: items.length ? ready : undefined },
          { key: 'photos', label: 'Current Site Photos', count: photos.data?.files.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'photos' ? (
        <FilesCard
          t={t}
          title="Current Site Photos"
          glyph={ICON.image}
          hue="blue"
          files={photos.data?.files}
          loading={photos.isLoading}
          onOpen={onOpen}
          empty="No current site photos uploaded."
        />
      ) : q.isLoading ? (
        <Loading t={t} />
      ) : q.isError ? (
        <Empty t={t} title="Couldn’t load the checklist" onRetry={() => void q.refetch()} />
      ) : (
        <View>
          {items.length ? (
            <StatGrid
              t={t}
              items={[
                { label: 'Ready', value: `${ready} / ${items.length}`, hue: 'green' },
                {
                  label: 'Not ready',
                  value: String(items.filter((i) => i.value === false).length),
                  hue: 'orange',
                },
              ]}
            />
          ) : null}
          <Card t={t} title="Site Readiness Checklist" glyph={ICON.todo} hue="green">
            {items.length ? (
              items.map((i, n) => (
                <View
                  key={i.key}
                  className="py-2.5"
                  style={n ? { borderTopWidth: 1, borderTopColor: t.border } : undefined}
                >
                  <View className="flex-row items-center">
                    <Text
                      className="mr-3 flex-1 font-madefor-medium text-[14px] leading-[20px]"
                      style={{ color: t.text }}
                    >
                      {i.label}
                    </Text>
                    <YesNo t={t} value={i.value} />
                  </View>
                  {i.remark ? (
                    <Text
                      selectable
                      className="mt-1 font-madefor text-[13px] leading-[18px]"
                      style={{ color: t.textMuted }}
                    >
                      {i.remark}
                    </Text>
                  ) : null}
                  {i.byClient ? (
                    <Text
                      className="mt-1 font-madefor-semibold text-[11.5px]"
                      style={{ color: hueOf(t, 'blue') }}
                    >
                      Updated by the client
                    </Text>
                  ) : null}
                </View>
              ))
            ) : (
              <Muted t={t}>No checklist questions set up.</Muted>
            )}
          </Card>
        </View>
      )}
    </View>
  );
}

// ─── Dispatch Planning ──────────────────────────────────────────────────────

export function DispatchPlanningPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const info = useDispatchPlanningInfo(vendorId, leadId);
  const pay = useDispatchPlanningPayment(vendorId, leadId);
  const pending = usePendingProjectAmount(vendorId, leadId);
  if (info.isLoading) return <Loading t={t} />;
  if (info.isError)
    return (
      <Empty t={t} title="Couldn’t load dispatch planning" onRetry={() => void info.refetch()} />
    );
  const d = info.data;
  const contact = (name?: string | null, no?: string | null) =>
    [name, no].filter(Boolean).join('\n') || null;

  return (
    <View>
      <RequiredDateBanner t={t} vendorId={vendorId} leadId={leadId} />
      <Card t={t} title="Dispatch Info" glyph={ICON.calendar} hue="blue">
        <Field
          t={t}
          first
          label="Required Date for Dispatch"
          value={fmtDate(d?.required_date_for_dispatch)}
        />
        <Field
          t={t}
          label="On-site Contact"
          value={contact(d?.onsite_contact_person_name, d?.onsite_contact_person_number)}
        />
        <Field
          t={t}
          label="Alternate Contact"
          value={contact(d?.alt_onsite_contact_person_name, d?.alt_onsite_contact_person_number)}
        />
        <Field t={t} label="Material Lift">
          <View className="mt-0.5">
            <YesNo t={t} value={d?.material_lift_availability ?? null} />
          </View>
        </Field>
        {d?.material_lift_availability && d.material_lift_size ? (
          <Field t={t} label="Lift Size" value={d.material_lift_size} />
        ) : null}
        <Field t={t} label="Vehicle Approachable">
          <View className="mt-0.5">
            <YesNo t={t} value={d?.vehicle_approachability_for_dispatch ?? null} />
          </View>
        </Field>
        {d?.dispatch_planning_remark ? (
          <Field t={t} stacked label="Remark" value={d.dispatch_planning_remark} />
        ) : null}
      </Card>
      <Card t={t} title="Payment Info" glyph={ICON.rupee} hue="green">
        <Field
          t={t}
          first
          label="Pending Project Amount"
          value={pending.data ? rupees(pending.data.pending_amount) : null}
        />
        {pay.isLoading ? (
          <Loading t={t} />
        ) : pay.payment ? (
          <>
            <Field t={t} label="Amount Received" value={rupees(pay.payment.amount)} />
            <Field t={t} label="Payment Date" value={fmtDate(pay.payment.date)} />
            {pay.payment.text ? (
              <Field t={t} stacked label="Payment Details" value={pay.payment.text} />
            ) : null}
            {pay.payment.file ? (
              <Field t={t} label="Payment Proof">
                <FileList t={t} files={[pay.payment.file]} onOpen={onOpen} />
              </Field>
            ) : null}
          </>
        ) : (
          <Field t={t} label="Payment" value="No payment recorded at this stage" />
        )}
      </Card>
    </View>
  );
}

// ─── Dispatch ───────────────────────────────────────────────────────────────

export function DispatchPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const [tab, setTab] = useState<'dispatch' | 'post'>('dispatch');
  const d = useDispatchDetails(vendorId, leadId);
  const docs = useFileEndpoint(
    'dispatch-docs',
    `${INST}/dispatch/vendorId/${vendorId}/leadId/${leadId}/dispatch-documents`,
  );
  const post = useFileEndpoint(
    'post-dispatch-docs',
    `${INST}/dispatch/vendorId/${vendorId}/leadId/${leadId}/post-dispatch-documents`,
    undefined,
    tab === 'post',
  );
  return (
    <View>
      <SubTabs
        t={t}
        tabs={[
          { key: 'dispatch', label: 'Dispatch' },
          { key: 'post', label: 'Post Dispatch', count: post.data?.files.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'post' ? (
        <FilesCard
          t={t}
          title="Post Dispatch Photos & Documents"
          glyph={ICON.image}
          hue="green"
          files={post.data?.files}
          loading={post.isLoading}
          onOpen={onOpen}
          empty="No post dispatch files uploaded."
        />
      ) : d.isLoading ? (
        <Loading t={t} />
      ) : (
        <View>
          <Card t={t} title="Dispatch Details" glyph={ICON.calendar} hue="blue">
            <Field t={t} first label="Dispatch Date" value={fmtDate(d.data?.dispatch_date)} />
            <Field t={t} label="Driver Name" value={d.data?.driver_name || null} />
            <Field t={t} label="Driver Contact" value={d.data?.driver_number || null} />
            <Field t={t} label="Vehicle No." value={d.data?.vehicle_no || null} />
            {d.data?.dispatch_remark ? (
              <Field t={t} stacked label="Dispatch Remark" value={d.data.dispatch_remark} />
            ) : null}
          </Card>
          <FilesCard
            t={t}
            title="Dispatch Photos & Documents"
            glyph={ICON.folder}
            hue="violet"
            files={docs.data?.files}
            loading={docs.isLoading}
            onOpen={onOpen}
            empty="No dispatch files uploaded."
          />
        </View>
      )}
    </View>
  );
}

// ─── Under Installation ─────────────────────────────────────────────────────

type UITab = 'installation' | 'misc' | 'issues' | 'handover' | 'partial';

export function UnderInstallationPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const [tab, setTab] = useState<UITab>('installation');
  const partial = usePartialOrders(vendorId, leadId);
  const misc = useMiscEntries(vendorId, leadId, tab === 'misc');
  const issues = useIssueLogs(vendorId, leadId, tab === 'issues');
  return (
    <View>
      <SubTabs
        t={t}
        tabs={[
          { key: 'installation', label: 'Under Installation' },
          { key: 'misc', label: 'Miscellaneous', count: misc.data?.length },
          { key: 'issues', label: 'Issue Log', count: issues.data?.length },
          { key: 'handover', label: 'Usable Handover' },
          ...(partial.data?.length
            ? [
                {
                  key: 'partial' as const,
                  label: 'Partial Order Request',
                  count: partial.data.length,
                },
              ]
            : []),
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'installation' ? (
        <InstallationDetails t={t} vendorId={vendorId} leadId={leadId} />
      ) : tab === 'misc' ? (
        <MiscList t={t} q={misc} onOpen={onOpen} />
      ) : tab === 'issues' ? (
        <IssueLogList t={t} q={issues} />
      ) : tab === 'handover' ? (
        <UsableHandover t={t} vendorId={vendorId} leadId={leadId} onOpen={onOpen} />
      ) : (
        <PartialOrders t={t} q={partial} onOpen={onOpen} />
      )}
    </View>
  );
}

function InstallationDetails({
  t,
  vendorId,
  leadId,
}: {
  t: StaffTheme;
  vendorId: number;
  leadId: number;
}) {
  const d = useUnderInstallation(vendorId, leadId);
  const installers = useInstallers(vendorId, leadId);
  if (d.isLoading) return <Loading t={t} />;
  const x = d.data;
  const step = (label: string, done: boolean | null | undefined, at: string | null | undefined) => (
    <Field t={t} label={label}>
      <View className="mt-0.5 flex-row items-center">
        <StatusBadge t={t} status={done ? 'APPROVED' : 'PENDING'} />
        <Text className="font-madefor text-[13px]" style={{ color: t.textMuted }}>
          {done ? (fmtDateTime(at) ?? 'Completed') : 'Not completed yet'}
        </Text>
      </View>
    </Field>
  );
  return (
    <View>
      <Card t={t} title="Installation" glyph={ICON.building} hue="green">
        <Field t={t} first label="Start Date" value={fmtDate(x?.actual_installation_start_date)} />
        <Field t={t} label="Expected End Date" value={fmtDate(x?.expected_installation_end_date)} />
        {step(
          'Carcass Installation',
          x?.is_carcass_installation_completed,
          x?.carcass_installation_completion_date,
        )}
        {step(
          'Shutter Installation',
          x?.is_shutter_installation_completed,
          x?.shutter_installation_completion_date,
        )}
      </Card>
      <Card t={t} title="Installers" glyph={ICON.user} hue="blue">
        {installers.isLoading ? (
          <Loading t={t} />
        ) : installers.data?.length ? (
          installers.data.map((i, n) => (
            <View
              key={i.mapping_id}
              className="pb-2"
              style={n ? { borderTopWidth: 1, borderTopColor: t.border } : undefined}
            >
              <Person t={t} name={i.installer_name} hue="blue" />
              <Text className="ml-9 font-madefor text-[12px]" style={{ color: t.textMuted }}>
                {[
                  i.contact_number,
                  i.assigned_by ? `Assigned by ${cleanName(i.assigned_by)}` : null,
                  fmtDate(i.assigned_date),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          ))
        ) : (
          <Muted t={t}>No installers assigned yet.</Muted>
        )}
      </Card>
    </View>
  );
}

function MiscList({
  t,
  q,
  onOpen,
}: {
  t: StaffTheme;
  q: ReturnType<typeof useMiscEntries>;
  onOpen: OpenFile;
}) {
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError)
    return <Empty t={t} title="Couldn’t load miscellaneous" onRetry={() => void q.refetch()} />;
  if (!q.data?.length) return <Empty t={t} glyph={ICON.note} title="No miscellaneous entries" />;
  return (
    <View>
      {q.data.map((m) => (
        <Card
          key={m.id}
          t={t}
          title={m.type ?? 'Miscellaneous'}
          glyph={ICON.note}
          hue={m.resolved ? 'green' : 'amber'}
          right={
            <StatusBadge
              t={t}
              status={m.resolved ? 'APPROVED' : m.approved === false ? 'REJECTED' : 'PENDING'}
            />
          }
        >
          {m.problem ? (
            <Field t={t} first stacked label="Problem" value={cleanText(m.problem)} />
          ) : null}
          {m.material ? (
            <Field t={t} first={!m.problem} stacked label="Material" value={m.material} />
          ) : null}
          {m.quantity != null ? <Field t={t} label="Quantity" value={String(m.quantity)} /> : null}
          {m.cost != null ? <Field t={t} label="Cost" value={rupees(m.cost)} /> : null}
          {m.teams.length ? (
            <Field t={t} label="Teams">
              <Chips t={t} items={m.teams} hue="blue" />
            </Field>
          ) : null}
          {m.expectedReady ? (
            <Field t={t} label="Expected Ready" value={fmtDate(m.expectedReady)} />
          ) : null}
          {m.requiredDelivery ? (
            <Field t={t} label="Required Delivery" value={fmtDate(m.requiredDelivery)} />
          ) : null}
          {m.remark ? <Field t={t} stacked label="Supervisor Remark" value={m.remark} /> : null}
          {m.solution ? <Field t={t} stacked label="Solution" value={m.solution} /> : null}
          {m.rejection ? (
            <Field t={t} stacked label="Rejection Reason" value={m.rejection} />
          ) : null}
          {m.resolved ? <Field t={t} label="Resolved On" value={fmtDate(m.resolvedAt)} /> : null}
          {m.returned ? <Field t={t} label="Returned" value="Yes" /> : null}
          <Field
            t={t}
            label="Raised"
            value={[cleanName(m.by), fmtDate(m.createdAt)].filter(Boolean).join(' · ') || null}
          />
          {m.files.length ? (
            <Field t={t} label="Files">
              <FileList t={t} files={m.files} onOpen={onOpen} />
            </Field>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

const IMPACT_HUE: Record<string, Hue> = { high: 'orange', medium: 'amber', low: 'green' };

function IssueLogList({ t, q }: { t: StaffTheme; q: ReturnType<typeof useIssueLogs> }) {
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError)
    return <Empty t={t} title="Couldn’t load issue log" onRetry={() => void q.refetch()} />;
  if (!q.data?.length) return <Empty t={t} glyph={ICON.info} title="No issues logged" />;
  return (
    <View>
      {q.data.map((l) => {
        const h = IMPACT_HUE[(l.impact ?? '').toLowerCase()] ?? 'blue';
        return (
          <Card
            key={l.id}
            t={t}
            title={l.types.join(', ') || 'Issue'}
            glyph={ICON.info}
            hue={h}
            right={
              l.impact ? (
                <View
                  className="rounded-md px-1.5 py-0.5"
                  style={{ backgroundColor: withAlpha(hueOf(t, h), t.isDark ? 0.24 : 0.12) }}
                >
                  <Text
                    className="font-madefor-semibold text-[11px] capitalize"
                    style={{ color: hueOf(t, h) }}
                  >
                    {l.impact} impact
                  </Text>
                </View>
              ) : undefined
            }
          >
            <Field
              t={t}
              first
              stacked
              label="Description"
              value={l.description ? cleanText(l.description) : null}
            />
            {l.teams.length ? (
              <Field t={t} label="Responsible Teams">
                <Chips t={t} items={l.teams} hue="violet" />
              </Field>
            ) : null}
            <Field
              t={t}
              label="Logged"
              value={
                [cleanName(l.by), fmtDateTime(l.createdAt)].filter(Boolean).join(' · ') || null
              }
            />
          </Card>
        );
      })}
    </View>
  );
}

function UsableHandover({
  t,
  vendorId,
  leadId,
  onOpen,
}: {
  t: StaffTheme;
  vendorId: number;
  leadId: number;
  onOpen: OpenFile;
}) {
  const q = useUsableHandover(vendorId, leadId);
  if (q.isLoading) return <Loading t={t} />;
  const h = q.handover;
  if (!h) return <Empty t={t} glyph={ICON.handshake} title="Usable handover not started" />;
  return (
    <View>
      <Banner
        t={t}
        hue={h.completed ? 'green' : 'amber'}
        glyph={h.completed ? ICON.check : ICON.clock}
        text={
          h.completed
            ? `Usable handover completed${h.completedAt ? ` on ${fmtDate(h.completedAt)}` : ''}`
            : 'Usable handover is not completed yet'
        }
      />
      {h.appEnabled ? (
        <Card t={t} title="Client Confirmation" glyph={ICON.user} hue="blue">
          <View className="pb-3 pt-1">
            <YesNo t={t} value={h.clientConfirmed} />
            {h.clientConfirmed && h.clientConfirmedAt ? (
              <Text className="mt-1 font-madefor text-[12.5px]" style={{ color: t.textMuted }}>
                Confirmed in the app on {fmtDateTime(h.clientConfirmedAt)}
              </Text>
            ) : !h.clientConfirmed ? (
              <Text className="mt-1 font-madefor text-[12.5px]" style={{ color: t.textMuted }}>
                Waiting for the client to confirm in the app
              </Text>
            ) : null}
          </View>
        </Card>
      ) : null}
      {h.pendingAnswer || h.pendingDetails ? (
        <Card t={t} title="Pending Work" glyph={ICON.todo} hue="amber">
          {h.pendingAnswer ? (
            <Field t={t} first label="Any pending work?" value={h.pendingAnswer} />
          ) : null}
          {h.pendingDetails ? (
            <Field
              t={t}
              first={!h.pendingAnswer}
              stacked
              label="Details"
              value={h.pendingDetails}
            />
          ) : null}
        </Card>
      ) : null}
      <FilesCard
        t={t}
        title="Final Site Photos"
        glyph={ICON.image}
        hue="blue"
        files={h.photos}
        onOpen={onOpen}
        empty="No final site photos."
      />
      <FilesCard
        t={t}
        title="Handover Documents"
        glyph={ICON.folder}
        hue="violet"
        files={h.documents}
        onOpen={onOpen}
        empty="No handover documents."
      />
    </View>
  );
}

function PartialOrders({
  t,
  q,
  onOpen,
}: {
  t: StaffTheme;
  q: ReturnType<typeof usePartialOrders>;
  onOpen: OpenFile;
}) {
  if (q.isLoading) return <Loading t={t} />;
  if (!q.data?.length) return <Empty t={t} glyph={ICON.file} title="No partial order requests" />;
  return (
    <View>
      {q.data.map((r) => (
        <Card
          key={r.id}
          t={t}
          title={r.type ?? 'Partial order'}
          glyph={ICON.file}
          hue={r.resolved ? 'green' : 'amber'}
          right={
            <StatusBadge
              t={t}
              status={r.resolved ? 'APPROVED' : r.status === 'rejected' ? 'REJECTED' : 'PENDING'}
            />
          }
        >
          <Field t={t} first label="Order Code" value={r.code} />
          <Field
            t={t}
            label="Status"
            value={
              r.resolved
                ? 'Resolved'
                : r.status
                  ? r.status.charAt(0).toUpperCase() + r.status.slice(1)
                  : null
            }
          />
          <Field t={t} label="Required Date" value={fmtDate(r.requiredDate)} />
          {r.remarks ? <Field t={t} stacked label="Remarks" value={cleanText(r.remarks)} /> : null}
          <Field
            t={t}
            label="Raised"
            value={[cleanName(r.by), fmtDate(r.createdAt)].filter(Boolean).join(' · ') || null}
          />
          {r.files.length ? (
            <Field t={t} label="Files">
              <FileList t={t} files={r.files} onOpen={onOpen} />
            </Field>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

// ─── Final Handover ─────────────────────────────────────────────────────────

type FHTab = 'handover' | 'pending' | 'partial' | 'misc';

export function FinalHandoverPanel({
  t,
  leadId,
  vendorId,
  onOpen,
  lead,
}: StageProps & { lead: StaffLead }) {
  const [tab, setTab] = useState<FHTab>('handover');
  const docs = useFinalHandoverDocs(vendorId, leadId);
  const pending = usePendingWorkTasks(vendorId, leadId, tab === 'pending');
  const partial = usePartialOrders(vendorId, leadId);
  const misc = useMiscEntries(vendorId, leadId, tab === 'misc');
  const amc = lead.is_amc_opted === true;

  return (
    <View>
      <SubTabs
        t={t}
        tabs={[
          { key: 'handover', label: 'Final Handover' },
          { key: 'pending', label: 'Pending Work', count: pending.data?.length },
          ...(partial.data?.length
            ? [
                {
                  key: 'partial' as const,
                  label: 'Partial Order Request',
                  count: partial.data.length,
                },
              ]
            : []),
          { key: 'misc', label: 'Miscellaneous Work', count: misc.data?.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'pending' ? (
        pending.isLoading ? (
          <Loading t={t} />
        ) : pending.data?.length ? (
          pending.data.map((task) => (
            <Card
              key={task.id}
              t={t}
              title="Pending work"
              glyph={ICON.todo}
              hue="amber"
              right={
                task.status ? (
                  <StatusBadge
                    t={t}
                    status={task.status === 'completed' ? 'APPROVED' : 'PENDING'}
                  />
                ) : undefined
              }
            >
              <Field t={t} first label="Due" value={fmtDate(task.due_date)} />
              {task.remark ? <Field t={t} stacked label="Remark" value={task.remark} /> : null}
            </Card>
          ))
        ) : (
          <Empty t={t} glyph={ICON.todo} title="No pending work" />
        )
      ) : tab === 'partial' ? (
        <PartialOrders t={t} q={partial} onOpen={onOpen} />
      ) : tab === 'misc' ? (
        <MiscList t={t} q={misc} onOpen={onOpen} />
      ) : docs.isLoading ? (
        <Loading t={t} />
      ) : (
        <View>
          <Card t={t} title="Handover Status" glyph={ICON.handshake} hue="green">
            <Field t={t} first label="AMC Opted">
              <View className="mt-0.5">
                <YesNo t={t} value={amc} />
              </View>
            </Field>
            <Field t={t} label="Client Confirmed">
              <View className="mt-0.5">
                <YesNo t={t} value={lead.final_handover_client_confirmed ?? false} />
              </View>
            </Field>
            {lead.final_handover_marked_at ? (
              <Field
                t={t}
                label="Handover Marked"
                value={fmtDateTime(lead.final_handover_marked_at)}
              />
            ) : null}
          </Card>
          <FilesCard
            t={t}
            title="Final Site Photos"
            glyph={ICON.image}
            hue="blue"
            files={docs.data?.finalSitePhotos}
            onOpen={onOpen}
            empty="No final site photos."
          />
          <FilesCard
            t={t}
            title="Warranty Card Photos"
            glyph={ICON.image}
            hue="violet"
            files={docs.data?.warrantyCard}
            onOpen={onOpen}
            empty="No warranty card photos."
          />
          <FilesCard
            t={t}
            title="Handover Booklet"
            glyph={ICON.note}
            hue="amber"
            files={docs.data?.handoverBooklet}
            onOpen={onOpen}
            empty="No handover booklet."
          />
          <FilesCard
            t={t}
            title="Final Handover Form"
            glyph={ICON.file}
            hue="orange"
            files={docs.data?.handoverForm}
            onOpen={onOpen}
            empty="No handover form."
          />
          <FilesCard
            t={t}
            title="QC Documents"
            glyph={ICON.check}
            hue="green"
            files={docs.data?.qcDocuments}
            onOpen={onOpen}
            empty="No QC documents."
          />
          {amc ? (
            <FilesCard
              t={t}
              title="AMC Contract Documents"
              glyph={ICON.file}
              hue="aqua"
              files={docs.data?.amcContract}
              onOpen={onOpen}
              empty="No AMC contract documents."
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

// ─── Servicing ──────────────────────────────────────────────────────────────

const SERVICE_STATUS: Record<string, { label: string; hue: Hue }> = {
  open: { label: 'Scheduled', hue: 'blue' },
  completed: { label: 'Completed', hue: 'green' },
  rejected: { label: 'Rejected', hue: 'orange' },
  closed: { label: 'Closed', hue: 'violet' },
};

export function ServicingPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const [tab, setTab] = useState<'free' | 'amc'>('free');
  const q = useServiceSchedules(vendorId, leadId);
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError)
    return <Empty t={t} title="Couldn’t load servicing" onRetry={() => void q.refetch()} />;
  const all = q.data ?? [];
  const list = all.filter((s) => s.type === tab).sort((a, b) => a.no - b.no);
  // Read once per render; fine for "is this visit overdue".
  const now = new Date(q.dataUpdatedAt).getTime();

  return (
    <View>
      <SubTabs
        t={t}
        tabs={[
          {
            key: 'free',
            label: 'Free Servicing',
            count: all.filter((s) => s.type === 'free').length,
          },
          { key: 'amc', label: 'AMC Servicing', count: all.filter((s) => s.type === 'amc').length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {!list.length ? (
        <Empty
          t={t}
          glyph={ICON.calendar}
          title={tab === 'free' ? 'No free services scheduled' : 'No AMC services scheduled'}
        />
      ) : (
        list.map((s) => {
          const st = SERVICE_STATUS[s.status] ?? { label: s.status, hue: 'blue' as Hue };
          const overdue =
            s.status === 'open' && s.scheduledFor && new Date(s.scheduledFor).getTime() < now;
          const c = hueOf(t, overdue ? 'orange' : st.hue);
          return (
            <Card
              key={s.id}
              t={t}
              title={`Service ${s.no}`}
              glyph={ICON.calendar}
              hue={overdue ? 'orange' : st.hue}
              right={
                <View
                  className="rounded-md px-1.5 py-0.5"
                  style={{ backgroundColor: withAlpha(c, t.isDark ? 0.24 : 0.12) }}
                >
                  <Text className="font-madefor-semibold text-[11px]" style={{ color: c }}>
                    {overdue ? 'Overdue' : st.label}
                  </Text>
                </View>
              }
            >
              <Field t={t} first label="Scheduled For" value={fmtDate(s.scheduledFor)} />
              {s.rescheduled && s.originalFor ? (
                <Field t={t} label="Originally" value={`${fmtDate(s.originalFor)} (rescheduled)`} />
              ) : null}
              {s.completedAt ? (
                <Field
                  t={t}
                  label="Completed"
                  value={[fmtDate(s.completedAt), cleanName(s.completedBy)]
                    .filter(Boolean)
                    .join(' · ')}
                />
              ) : null}
              {s.completionRemark ? (
                <Field t={t} stacked label="Remark" value={s.completionRemark} />
              ) : null}
              {s.rejectionRemark ? (
                <Field t={t} stacked label="Rejection Remark" value={s.rejectionRemark} />
              ) : null}
              {s.closureReason ? (
                <Field t={t} stacked label="Closure Reason" value={s.closureReason} />
              ) : null}
              {s.files.length ? (
                <Field t={t} label="Files">
                  <FileList t={t} files={s.files} onOpen={onOpen} />
                </Field>
              ) : null}
            </Card>
          );
        })
      )}
    </View>
  );
}
