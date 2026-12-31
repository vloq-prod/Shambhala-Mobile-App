import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { Glyph, type Hue } from '@/components/staff-modules';
import {
  type DesignReviewEntry,
  type DesignSelection,
  type FMField,
  type FMUpload,
  type FMValue,
  type LeadFile,
  type LeadInstance,
  useClientApproval,
  useClientDocs,
  useClientRequiredDate,
  useDesignReview,
  useDesignSelections,
  useFileEndpoint,
  useFinalMeasurement,
  useFMRequirements,
  useLeadInstances,
  useNoOfBoxes,
  useOrderLogin,
  useSiteMeasurement,
} from '@/lib/staff-lead-details-api';
import { type StaffTheme, withAlpha } from '@/lib/staff-theme';

import {
  Card,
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
  rupees,
  StatGrid,
  StatusBadge,
  SubTabs,
} from './ui';

// Lead details stages from Final Measurement to Ready To Dispatch, read-only
// versions of the web's stage screens (FinalMeasurementDetails,
// view-client-documentation, client-approval-details, TechCheckDetails,
// OrderLoginDetails, lead-details-production-tabs, ReadyToDispatchDetails).

interface StageProps {
  t: StaffTheme;
  leadId: number;
  vendorId: number;
  onOpen: OpenFile;
}

// ─── Shared bits ────────────────────────────────────────────────────────────

/** Instance chips for per-instance stages; picks the first by default. */
function useInstancePicker(vendorId: number, leadId: number) {
  const q = useLeadInstances(vendorId, leadId);
  const [picked, setPicked] = useState<number | null>(null);
  const instances = q.data ?? [];
  const current = instances.find((i) => i.id === picked) ?? instances[0] ?? null;
  return { q, instances, current, setPicked };
}

function InstanceTabs({
  t,
  instances,
  current,
  onPick,
  done,
}: {
  t: StaffTheme;
  instances: LeadInstance[];
  current: LeadInstance | null;
  onPick: (id: number) => void;
  /** Marks instances that finished this stage. */
  done?: (i: LeadInstance) => boolean;
}) {
  if (instances.length < 2 || !current) return null;
  return (
    <SubTabs
      t={t}
      tabs={instances.map((i) => ({
        key: String(i.id),
        label: `${done?.(i) ? '✓ ' : ''}${i.title}`,
      }))}
      value={String(current.id)}
      onChange={(k) => onPick(Number(k))}
    />
  );
}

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
  remark,
}: {
  t: StaffTheme;
  title: string;
  glyph: string;
  hue: Hue;
  files: LeadFile[] | undefined;
  loading?: boolean;
  onOpen: OpenFile;
  empty: string;
  remark?: string | null;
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
        <>
          <FileList t={t} files={files ?? []} onOpen={onOpen} empty={empty} />
          {remark ? <Field t={t} stacked label="Remark" value={remark} /> : null}
        </>
      )}
    </Card>
  );
}

function SelectionsCard({ t, selections }: { t: StaffTheme; selections: DesignSelection[] }) {
  return (
    <Card t={t} title="Design Selections" glyph={ICON.palette} hue="violet">
      {selections.length ? (
        selections.map((s, i) => (
          <Field key={s.id} t={t} first={i === 0} label={s.type} value={s.desc ?? 'Not selected'} />
        ))
      ) : (
        <Muted t={t}>No selections saved yet.</Muted>
      )}
    </Card>
  );
}

// ─── Final Measurement ──────────────────────────────────────────────────────

export function FinalMeasurementPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const q = useFinalMeasurement(vendorId, leadId);
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError || !q.data)
    return <Empty t={t} title="Couldn’t load final measurement" onRetry={() => void q.refetch()} />;
  const d = q.data;
  return (
    <View>
      <FMRequirementsCard t={t} vendorId={vendorId} leadId={leadId} onOpen={onOpen} />
      <FilesCard
        t={t}
        title="Current Site Photos"
        glyph={ICON.image}
        hue="blue"
        files={d.photos}
        onOpen={onOpen}
        empty="No site photos uploaded."
      />
      <FilesCard
        t={t}
        title="Measurement Documents"
        glyph={ICON.ruler}
        hue="orange"
        files={d.documents}
        onOpen={onOpen}
        empty="No measurement documents."
      />
      <Card t={t} title="Notes" glyph={ICON.note} hue="amber">
        <Text
          selectable
          className="pb-3 pt-1 font-madefor text-[14px] leading-[20px]"
          style={{ color: d.note && d.note !== 'N/A' ? t.text : t.textMuted }}
        >
          {d.note && d.note !== 'N/A' ? cleanText(d.note) : 'No description provided.'}
        </Text>
      </Card>
    </View>
  );
}

const isFilled = (v: FMValue | undefined) =>
  v !== undefined && v !== '' && (!Array.isArray(v) || v.length > 0);

const flatFields = (fields: FMField[]): FMField[] =>
  fields.flatMap((f) => [
    f,
    ...flatFields(f.fields ?? []),
    ...(f.options ?? []).flatMap((o) => flatFields(o.fields)),
  ]);

const hasAnswers = (fields: FMField[], answers: Record<string, FMValue>) =>
  flatFields(fields).some((f) => f.type !== 'group' && !f.purpose && isFilled(answers[f.key]));

function FMRequirementsCard({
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
  const q = useFMRequirements(vendorId, leadId);
  // Older backends without the checklist: just leave the card out.
  if (q.isError) return null;
  const uploads = Object.fromEntries((q.data?.uploads ?? []).map((u) => [u.id, u]));
  return (
    <Card t={t} title="FM Requirements" glyph={ICON.todo} hue="green">
      {q.isLoading ? (
        <Loading t={t} />
      ) : !q.data?.responses.length ? (
        <Muted t={t}>No checklist values have been saved for this lead yet.</Muted>
      ) : (
        q.data.responses.map((r, i) => (
          <View
            key={r.product_type_id}
            className="pb-2 pt-2.5"
            style={i ? { borderTopWidth: 1, borderTopColor: t.border } : undefined}
          >
            <View className="mb-1 flex-row items-center">
              <Text className="flex-1 font-sora-semibold text-[14.5px]" style={{ color: t.text }}>
                {r.productType?.type ?? 'Product type'}
              </Text>
              <StatusBadge t={t} status={r.is_complete ? 'APPROVED' : 'PENDING'} />
            </View>
            <Text className="mb-1 font-madefor text-[12px]" style={{ color: t.textMuted }}>
              {r.is_complete ? 'Submitted' : 'Draft'} · Last updated {fmtDate(r.updated_at) ?? '—'}
            </Text>
            {hasAnswers(r.field_snapshot, r.answers) ? (
              <FMAnswers
                t={t}
                fields={r.field_snapshot}
                answers={r.answers}
                uploads={uploads}
                onOpen={onOpen}
              />
            ) : (
              <Muted t={t}>No values recorded for this product yet.</Muted>
            )}
          </View>
        ))
      )}
    </Card>
  );
}

function FMAnswers({
  t,
  fields,
  answers,
  uploads,
  onOpen,
}: {
  t: StaffTheme;
  fields: FMField[];
  answers: Record<string, FMValue>;
  uploads: Record<string, FMUpload>;
  onOpen: OpenFile;
}) {
  return (
    <View>
      {fields.map((field) => {
        if (field.purpose) return null;
        const value = answers[field.key];
        if (field.type === 'group' || field.type === 'tab') {
          if (!hasAnswers(field.fields ?? [], answers)) return null;
          return (
            <View key={field.key} className="mt-2">
              <Text
                className="mb-0.5 font-madefor-semibold text-[11.5px] uppercase tracking-[0.8px]"
                style={{ color: t.textMuted }}
              >
                {field.label}
              </Text>
              <FMAnswers
                t={t}
                fields={field.fields ?? []}
                answers={answers}
                uploads={uploads}
                onOpen={onOpen}
              />
            </View>
          );
        }
        if (!isFilled(value)) return null;
        const option = field.options?.find((o) => o.key === value);
        const followUps = option && hasAnswers(option.fields, answers) ? option.fields : null;
        let body: React.ReactNode;
        if (field.type === 'upload') {
          const files: LeadFile[] = (value as string[])
            .map((id) => uploads[id])
            .filter(Boolean)
            .map((u) => ({ id: u.id, name: u.original_name, url: u.url, createdAt: u.created_at }));
          body = <FileList t={t} files={files} onOpen={onOpen} empty="Files not available." />;
        } else if (field.type === 'observations') {
          body = (value as { title: string; remark: string }[]).map((row, i) => (
            <Text
              key={i}
              className="mt-1 font-madefor text-[14px] leading-[20px]"
              style={{ color: t.text }}
            >
              {i + 1}. <Text className="font-madefor-semibold">{row.title}</Text>
              {row.remark ? ` — ${row.remark}` : ''}
            </Text>
          ));
        } else if (field.type === 'yes_no') {
          body = (
            <Text
              className="mt-0.5 font-madefor-semibold text-[14px]"
              style={{ color: hueOf(t, value === 'yes' ? 'green' : 'orange') }}
            >
              {value === 'yes' ? 'Yes' : 'No'}
            </Text>
          );
        } else {
          body = (
            <Text
              selectable
              className="mt-0.5 font-madefor-medium text-[14px] leading-[20px]"
              style={{ color: t.text }}
            >
              {option?.label ?? String(value)}
            </Text>
          );
        }
        return (
          <View
            key={field.key}
            className="py-2"
            style={{ borderTopWidth: 1, borderTopColor: t.border }}
          >
            <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
              {field.label}
            </Text>
            {body}
            {followUps ? (
              <View className="ml-3 mt-1">
                <FMAnswers
                  t={t}
                  fields={followUps}
                  answers={answers}
                  uploads={uploads}
                  onOpen={onOpen}
                />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

// ─── Client Documentation (and the merged Client Docs & Approval) ──────────

export function ClientDocsPanel({
  t,
  leadId,
  vendorId,
  userId,
  merged,
  onOpen,
}: StageProps & { userId: number; merged: boolean }) {
  const docs = useClientDocs(vendorId, leadId, userId);
  const selections = useDesignSelections(vendorId, leadId);
  const review = useDesignReview(vendorId, leadId, merged);
  const [picked, setPicked] = useState<number | null>(null);

  if (docs.isLoading) return <Loading t={t} />;
  if (docs.isError || !docs.data)
    return (
      <Empty t={t} title="Couldn’t load client documentation" onRetry={() => void docs.refetch()} />
    );
  const { instances, byInstance } = docs.data;
  const current = instances.find((i) => i.id === picked) ?? instances[0] ?? null;
  const files = current ? (byInstance[current.id] ?? byInstance[0]) : byInstance[0];
  const sel = (selections.data ?? []).filter(
    (s) => !current || s.instanceId === current.id || s.instanceId === null,
  );

  return (
    <View>
      {merged && review.data ? <ReviewCard t={t} review={review.data} /> : null}
      {instances.length > 1 && current ? (
        <SubTabs
          t={t}
          tabs={instances.map((i) => ({ key: String(i.id), label: i.title }))}
          value={String(current.id)}
          onChange={(k) => setPicked(Number(k))}
        />
      ) : null}
      {selections.isLoading ? <Loading t={t} /> : <SelectionsCard t={t} selections={sel} />}
      <FilesCard
        t={t}
        title="Project Files"
        glyph={ICON.folder}
        hue="blue"
        files={files?.project}
        onOpen={onOpen}
        empty="No project files uploaded."
      />
      <FilesCard
        t={t}
        title="Pytha Design Files"
        glyph={ICON.palette}
        hue="orange"
        files={files?.design}
        onOpen={onOpen}
        empty="No design files uploaded."
      />
      {merged && review.data?.legacy_approved ? (
        <View className="mt-1">
          <Text className="mb-2 ml-1 font-sora-semibold text-[15px]" style={{ color: t.text }}>
            Client Approval
          </Text>
          <Text
            className="-mt-1.5 mb-2 ml-1 font-madefor text-[12px]"
            style={{ color: t.textMuted }}
          >
            Recorded with the earlier approval form
          </Text>
          <ClientApprovalPanel t={t} leadId={leadId} vendorId={vendorId} onOpen={onOpen} />
        </View>
      ) : null}
    </View>
  );
}

const REVIEW_STATUS: Record<string, { label: string; hue: Hue }> = {
  NOT_READY: { label: 'Not ready for review', hue: 'amber' },
  READY_TO_REQUEST: { label: 'Ready to send for review', hue: 'blue' },
  PENDING: { label: 'Waiting for the client', hue: 'amber' },
  CHANGES_REQUIRED: { label: 'Client asked for changes', hue: 'orange' },
  APPROVED: { label: 'Approved by the client', hue: 'green' },
};

const DECISION_LABEL: Record<DesignReviewEntry['decision'], string> = {
  REQUESTED: 'Sent for review',
  APPROVED: 'Approved',
  CHANGES_REQUIRED: 'Changes required',
};

function ReviewCard({
  t,
  review,
}: {
  t: StaffTheme;
  review: NonNullable<ReturnType<typeof useDesignReview>['data']>;
}) {
  const s = REVIEW_STATUS[review.status] ?? { label: review.status, hue: 'blue' as Hue };
  const c = hueOf(t, s.hue);
  return (
    <Card t={t} title="Client Review" glyph={ICON.check} hue={s.hue}>
      <View className="flex-row items-center pb-2 pt-1">
        <View className="mr-2 h-2 w-2 rounded-full" style={{ backgroundColor: c }} />
        <Text className="flex-1 font-madefor-semibold text-[14px]" style={{ color: t.text }}>
          {s.label}
        </Text>
        {review.round > 1 ? (
          <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
            Round {review.round}
          </Text>
        ) : null}
      </View>
      {review.status === 'NOT_READY' && review.missing_requirements.length ? (
        <Field
          t={t}
          stacked
          label="Still needed"
          value={review.missing_requirements.map((m) => `• ${m}`).join('\n')}
        />
      ) : null}
      {review.history.map((h) => (
        <View key={h.id} className="py-2.5" style={{ borderTopWidth: 1, borderTopColor: t.border }}>
          <View className="flex-row items-center">
            <Text className="flex-1 font-madefor-semibold text-[13.5px]" style={{ color: t.text }}>
              {DECISION_LABEL[h.decision]}
              <Text className="font-madefor text-[12.5px]" style={{ color: t.textMuted }}>
                {'  '}
                {h.decided_by.kind === 'client'
                  ? 'by the client'
                  : `by ${cleanName(h.decided_by.name) ?? 'staff'}`}
              </Text>
            </Text>
            <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
              {fmtDate(h.created_at)}
            </Text>
          </View>
          {h.remark ? (
            <Text
              selectable
              className="mt-1 font-madefor text-[13.5px] leading-[19px]"
              style={{ color: t.text }}
            >
              {h.remark}
            </Text>
          ) : null}
          {h.items.length ? (
            <Text className="mt-1 font-madefor text-[12.5px]" style={{ color: t.textMuted }}>
              {h.items
                .map((it) => [it.label, it.instance_title].filter(Boolean).join(' · '))
                .join(', ')}
            </Text>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

// ─── Client Approval ────────────────────────────────────────────────────────

export function ClientApprovalPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const q = useClientApproval(vendorId, leadId);
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError || !q.data)
    return <Empty t={t} title="Couldn’t load client approval" onRetry={() => void q.refetch()} />;
  const d = q.data;
  return (
    <View>
      {d.techCheckUser ? (
        <Card t={t} title="Tech Check Assigned To" glyph={ICON.user} hue="blue">
          <Text className="pb-3 pt-1 font-madefor-medium text-[14px]" style={{ color: t.text }}>
            {cleanName(d.techCheckUser)}
          </Text>
        </Card>
      ) : null}
      {d.payment ? (
        <Card t={t} title="Advance Payment" glyph={ICON.rupee} hue="green">
          <Field t={t} first label="Amount" value={rupees(d.payment.amount)} />
          <Field t={t} label="Payment Date" value={fmtDate(d.payment.date)} />
          {d.payment.text ? (
            <Field t={t} stacked label="Payment Details" value={d.payment.text} />
          ) : null}
          {d.paymentFile ? (
            <Field t={t} label="Payment Proof">
              <FileList t={t} files={[d.paymentFile]} onOpen={onOpen} />
            </Field>
          ) : null}
        </Card>
      ) : null}
      <FilesCard
        t={t}
        title="Client Approval Screenshots"
        glyph={ICON.image}
        hue="violet"
        files={d.screenshots}
        onOpen={onOpen}
        empty="No approval screenshots uploaded yet."
      />
    </View>
  );
}

// ─── Tech Check ─────────────────────────────────────────────────────────────

type DocFilter = 'ALL' | 'APPROVED' | 'PENDING' | 'REJECTED';

export function TechCheckPanel({
  t,
  leadId,
  vendorId,
  userId,
  onOpen,
}: StageProps & { userId: number }) {
  const { q, instances, current, setPicked } = useInstancePicker(vendorId, leadId);
  const docs = useClientDocs(vendorId, leadId, userId);
  const selections = useDesignSelections(vendorId, leadId);
  const ism = useSiteMeasurement(leadId);
  const fm = useFinalMeasurement(vendorId, leadId);
  const [filter, setFilter] = useState<DocFilter>('ALL');

  const files = docs.data
    ? current
      ? (docs.data.byInstance[current.id] ?? docs.data.byInstance[0])
      : docs.data.byInstance[0]
    : undefined;
  const all = useMemo(() => [...(files?.project ?? []), ...(files?.design ?? [])], [files]);
  const statusOf = (f: LeadFile) => (f.status ?? 'PENDING').toUpperCase();
  const count = (s: DocFilter) => all.filter((f) => statusOf(f) === s).length;
  const pass = (f: LeadFile) => filter === 'ALL' || statusOf(f) === filter;

  if (q.isLoading || docs.isLoading) return <Loading t={t} />;
  if (docs.isError)
    return <Empty t={t} title="Couldn’t load tech check" onRetry={() => void docs.refetch()} />;

  return (
    <View>
      <InstanceTabs
        t={t}
        instances={instances}
        current={current}
        onPick={setPicked}
        done={(i) => i.techCheckDone}
      />
      {current ? (
        <Banner
          t={t}
          hue={current.techCheckDone ? 'green' : 'amber'}
          glyph={current.techCheckDone ? ICON.check : ICON.clock}
          text={
            current.techCheckDone
              ? `Tech check completed for ${current.title}`
              : `Tech check pending for ${current.title}`
          }
        />
      ) : null}
      <SubTabs
        t={t}
        tabs={[
          { key: 'ALL', label: 'Total Docs', count: all.length },
          { key: 'APPROVED', label: 'Approved', count: count('APPROVED') },
          { key: 'PENDING', label: 'Pending', count: count('PENDING') },
          { key: 'REJECTED', label: 'Rejected', count: count('REJECTED') },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <FilesCard
        t={t}
        title="Project Files"
        glyph={ICON.folder}
        hue="blue"
        files={(files?.project ?? []).filter(pass)}
        onOpen={onOpen}
        empty="No project files found."
      />
      <FilesCard
        t={t}
        title="Design Files"
        glyph={ICON.palette}
        hue="orange"
        files={(files?.design ?? []).filter(pass)}
        onOpen={onOpen}
        empty="No design files found."
      />
      <SelectionsCard
        t={t}
        selections={(selections.data ?? []).filter(
          (s) => !current || s.instanceId === current.id || s.instanceId === null,
        )}
      />
      <FilesCard
        t={t}
        title="Initial Site Measurement"
        glyph={ICON.ruler}
        hue="violet"
        files={ism.data?.documents}
        loading={ism.isLoading}
        onOpen={onOpen}
        empty="No site measurement documents."
      />
      <FilesCard
        t={t}
        title="Final Measurement Documents"
        glyph={ICON.ruler}
        hue="green"
        files={fm.data?.documents}
        loading={fm.isLoading}
        onOpen={onOpen}
        empty="No final measurement documents."
      />
    </View>
  );
}

// ─── Order Login ────────────────────────────────────────────────────────────

type OrderLoginTab = 'approved' | 'production' | 'orderLogin';

export function OrderLoginPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const { q, instances, current, setPicked } = useInstancePicker(vendorId, leadId);
  const [tab, setTab] = useState<OrderLoginTab>('orderLogin');
  const instanceId = current?.id ?? null;
  const base = `/leads/production/order-login/vendorId/${vendorId}/leadId/${leadId}`;
  const approved = useFileEndpoint('tech-check-approved', `${base}/tech-check-approved`);
  const production = useFileEndpoint(
    'production-files',
    `${base}/production-files`,
    instanceId,
    !q.isLoading,
  );
  const items = useOrderLogin(vendorId, leadId, instanceId);

  if (q.isLoading) return <Loading t={t} />;
  const approvedFiles = (approved.data?.files ?? []).filter(
    (f) => !instanceId || f.instanceId == null || f.instanceId === instanceId,
  );

  return (
    <View>
      <InstanceTabs
        t={t}
        instances={instances}
        current={current}
        onPick={setPicked}
        done={(i) => i.orderLoginDone}
      />
      <RequiredDateBanner t={t} vendorId={vendorId} leadId={leadId} />
      <SubTabs
        t={t}
        tabs={[
          { key: 'approved', label: 'Approved Documents', count: approvedFiles.length },
          { key: 'production', label: 'Production Files', count: production.data?.files.length },
          { key: 'orderLogin', label: 'Order Login', count: items.data?.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'approved' ? (
        <FilesCard
          t={t}
          title="Approved Documents"
          glyph={ICON.check}
          hue="green"
          files={approvedFiles}
          loading={approved.isLoading}
          onOpen={onOpen}
          empty="No approved documents yet."
        />
      ) : tab === 'production' ? (
        <FilesCard
          t={t}
          title="Production Files"
          glyph={ICON.folder}
          hue="blue"
          files={production.data?.files}
          loading={production.isLoading}
          onOpen={onOpen}
          empty="No production files uploaded."
        />
      ) : (
        <OrderLoginItems t={t} q={items} />
      )}
    </View>
  );
}

function OrderLoginItems({
  t,
  q,
  showProgress,
}: {
  t: StaffTheme;
  q: ReturnType<typeof useOrderLogin>;
  /** Under Production: show each item's completion. */
  showProgress?: boolean;
}) {
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError)
    return <Empty t={t} title="Couldn’t load order login" onRetry={() => void q.refetch()} />;
  const items = q.data ?? [];
  if (!items.length)
    return (
      <Empty
        t={t}
        glyph={ICON.todo}
        title="Order login is still pending"
        body="Order login hasn’t been filled for this item yet."
      />
    );
  const done = items.filter((i) => i.completed).length;
  return (
    <View>
      {showProgress ? (
        <StatGrid
          t={t}
          items={[
            { label: 'Items completed', value: `${done} / ${items.length}`, hue: 'green' },
            { label: 'In production', value: String(items.length - done), hue: 'amber' },
          ]}
        />
      ) : null}
      {items.map((i) => (
        <Card
          key={i.id}
          t={t}
          title={i.itemType}
          glyph={ICON.building}
          hue={i.completed ? 'green' : 'amber'}
          right={<StatusBadge t={t} status={i.completed ? 'APPROVED' : 'PENDING'} />}
        >
          {i.desc ? <Field t={t} first stacked label="Description" value={i.desc} /> : null}
          <Field
            t={t}
            first={!i.desc}
            label="Vendor"
            value={i.vendorName ? `${i.vendorName}${i.inHouse ? ' (in-house)' : ''}` : null}
          />
          {i.vendorContact ? <Field t={t} label="Vendor Contact" value={i.vendorContact} /> : null}
          <Field t={t} label="Est. Completion" value={fmtDate(i.estimatedDate)} />
          {i.completed ? (
            <Field t={t} label="Completed On" value={fmtDateTime(i.completedDate)} />
          ) : null}
        </Card>
      ))}
    </View>
  );
}

// ─── Production ─────────────────────────────────────────────────────────────

type ProductionTab = 'files' | 'pre' | 'under' | 'post';

export function ProductionPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const { q, instances, current, setPicked } = useInstancePicker(vendorId, leadId);
  const [tab, setTab] = useState<ProductionTab>('under');
  const instanceId = current?.id ?? null;
  const ready = !q.isLoading;
  const ol = `/leads/production/order-login/vendorId/${vendorId}/leadId/${leadId}`;
  const post = `/leads/production/post-production/vendorId/${vendorId}/leadId/${leadId}`;
  const production = useFileEndpoint(
    'production-files',
    `${ol}/production-files`,
    instanceId,
    ready && tab === 'files',
  );
  const pre = useFileEndpoint(
    'pre-production',
    `${post}/get-pre-production-files`,
    instanceId,
    ready && tab === 'pre',
  );
  const qc = useFileEndpoint(
    'qc-photos',
    `${post}/get-qc-photos`,
    instanceId,
    ready && tab === 'post',
  );
  const woodwork = useFileEndpoint(
    'woodwork',
    `${post}/get-woodwork-packing-details`,
    instanceId,
    ready && tab === 'post',
  );
  const hardware = useFileEndpoint(
    'hardware',
    `${post}/get-hardware-packing-details`,
    instanceId,
    ready && tab === 'post',
  );
  const boxes = useNoOfBoxes(vendorId, leadId, instanceId);
  const items = useOrderLogin(vendorId, leadId, instanceId);

  if (q.isLoading) return <Loading t={t} />;

  return (
    <View>
      <InstanceTabs
        t={t}
        instances={instances}
        current={current}
        onPick={setPicked}
        done={(i) => i.productionDone}
      />
      {current ? (
        <Banner
          t={t}
          hue={current.productionDone ? 'green' : 'amber'}
          glyph={current.productionDone ? ICON.check : ICON.clock}
          text={
            current.productionDone
              ? `Production completed for ${current.title}`
              : current.preProdDone
                ? `${current.title} is under production`
                : `Pre production pending for ${current.title}`
          }
        />
      ) : null}
      <SubTabs
        t={t}
        tabs={[
          { key: 'files', label: 'Production Files' },
          { key: 'pre', label: 'Pre Production' },
          { key: 'under', label: 'Under Production' },
          { key: 'post', label: 'Post Production' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'files' ? (
        <FilesCard
          t={t}
          title="Production Files"
          glyph={ICON.folder}
          hue="blue"
          files={production.data?.files}
          loading={production.isLoading}
          onOpen={onOpen}
          empty="No production files uploaded."
        />
      ) : tab === 'pre' ? (
        <FilesCard
          t={t}
          title="Pre Production Files"
          glyph={ICON.file}
          hue="violet"
          files={pre.data?.files}
          loading={pre.isLoading}
          onOpen={onOpen}
          empty="No pre production files uploaded."
        />
      ) : tab === 'under' ? (
        <OrderLoginItems t={t} q={items} showProgress />
      ) : (
        <View>
          <StatGrid
            t={t}
            items={[
              {
                label: 'No. of Boxes',
                value: boxes.data != null ? String(boxes.data) : boxes.isLoading ? '…' : 'Not set',
                hue: 'aqua',
              },
            ]}
          />
          <FilesCard
            t={t}
            title="QC Photos"
            glyph={ICON.image}
            hue="green"
            files={qc.data?.files}
            loading={qc.isLoading}
            onOpen={onOpen}
            empty="No QC photos uploaded."
          />
          <FilesCard
            t={t}
            title="Woodwork Packing"
            glyph={ICON.building}
            hue="amber"
            files={woodwork.data?.files}
            loading={woodwork.isLoading}
            remark={woodwork.data?.remark}
            onOpen={onOpen}
            empty="No woodwork packing details."
          />
          <FilesCard
            t={t}
            title="Hardware Packing"
            glyph={ICON.building}
            hue="orange"
            files={hardware.data?.files}
            loading={hardware.isLoading}
            remark={hardware.data?.remark}
            onOpen={onOpen}
            empty="No hardware packing details."
          />
        </View>
      )}
    </View>
  );
}

// ─── Ready To Dispatch ──────────────────────────────────────────────────────

export function ReadyToDispatchPanel({ t, leadId, vendorId, onOpen }: StageProps) {
  const photos = useFileEndpoint(
    'rtd-photos',
    `/leads/production/ready-to-dispatch/vendorId/${vendorId}/leadId/${leadId}/current-site-photos`,
  );
  return (
    <View>
      <RequiredDateBanner t={t} vendorId={vendorId} leadId={leadId} />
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
    </View>
  );
}
