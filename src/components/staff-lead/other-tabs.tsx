import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glyph, type Hue } from '@/components/staff-modules';
import {
  type HistoryType,
  type LeadChatMessage,
  type LeadLog,
  type LeadFile,
  stageFiles,
  useCreateLeadChatRoom,
  useLeadChatMessages,
  useLeadChatRoom,
  useLeadDocuments,
  useLeadLogs,
  useLeadTasks,
  usePaymentRecords,
  useSendLeadChatMessage,
} from '@/lib/staff-lead-details-api';
import { type StaffTheme, withAlpha } from '@/lib/staff-theme';

import {
  AccordionHeader,
  Card,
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
  initials,
  Loading,
  type OpenFile,
  RoundBadge,
  rupees,
  StatGrid,
} from './ui';

// The web lead page's other tabs: History, Payment, Documents, To-Do Task
// and Chats (internal staff chat on the lead).

// ─── History ────────────────────────────────────────────────────────────────

const HISTORY_TABS: { key: 'all' | HistoryType; label: string; glyph: string; hue: Hue }[] = [
  { key: 'all', label: 'All', glyph: ICON.history, hue: 'blue' },
  { key: 'Lead', label: 'Lead', glyph: ICON.user, hue: 'violet' },
  { key: 'Task', label: 'Tasks', glyph: ICON.todo, hue: 'amber' },
  { key: 'FollowUp', label: 'Follow-ups', glyph: ICON.phone, hue: 'aqua' },
  { key: 'Approval', label: 'Approvals', glyph: ICON.check, hue: 'green' },
];

/** History filters as a row of icon tiles; the selected one takes its colour. */
function HistoryFilters({
  t,
  value,
  onChange,
}: {
  t: StaffTheme;
  value: 'all' | HistoryType;
  onChange: (k: 'all' | HistoryType) => void;
}) {
  return (
    <View
      className="mb-3 flex-row rounded-[18px] p-1.5"
      style={{ backgroundColor: t.surface, borderWidth: t.isDark ? 1 : 0, borderColor: t.border }}
    >
      {HISTORY_TABS.map((tab) => {
        const on = tab.key === value;
        const c = hueOf(t, tab.hue);
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${tab.label} history`}
            className="flex-1 active:opacity-70"
          >
            <View
              className="items-center rounded-[13px] py-2"
              style={{ backgroundColor: on ? withAlpha(c, t.isDark ? 0.22 : 0.11) : undefined }}
            >
              <View
                className="mb-1 h-8 w-8 items-center justify-center rounded-[10px]"
                style={{
                  backgroundColor: on ? c : withAlpha(t.textMuted, t.isDark ? 0.16 : 0.1),
                }}
              >
                <Glyph d={tab.glyph} color={on ? '#FFFFFF' : t.textMuted} size={15} />
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="px-0.5 font-madefor-semibold text-[11.5px]"
                style={{ color: on ? c : t.textMuted }}
              >
                {tab.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const LOG_ICON = {
  plus: 'M12 5v14M5 12h14',
  edit: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z',
  move: 'M5 12h14M12 5l7 7-7 7',
  trash: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
};

/** What kind of change a log line is, for its icon, colour and tag. */
function logKind(log: LeadLog): { label: string; glyph: string; hue: Hue } {
  const a = log.action;
  if (/payment|₹/i.test(a)) return { label: 'Payment', glyph: ICON.rupee, hue: 'green' };
  if (log.action_type === 'STATUS_CHANGE' || /\bmoved to\b/i.test(a))
    return { label: 'Stage moved', glyph: LOG_ICON.move, hue: 'violet' };
  if (log.task_id || /^task\b|\btask\b/i.test(a))
    return { label: 'Task', glyph: ICON.todo, hue: 'amber' };
  if (/\b(re)?assigned to\b/i.test(a)) return { label: 'Assigned', glyph: ICON.user, hue: 'blue' };
  if (log.action_type === 'UPLOAD' || log.docs?.length)
    return { label: 'Upload', glyph: ICON.folder, hue: 'aqua' };
  if (log.action_type === 'DELETE')
    return { label: 'Removed', glyph: LOG_ICON.trash, hue: 'orange' };
  if (log.action_type === 'CREATE') return { label: 'Added', glyph: LOG_ICON.plus, hue: 'blue' };
  return { label: 'Updated', glyph: LOG_ICON.edit, hue: 'blue' };
}

/** "Main text — Remark: x — Details: N/A" → main text + the filled-in extras. */
function splitAction(action: string) {
  const [main, ...rest] = cleanText(action).split(/\s+—\s+/);
  const extra = rest.filter((r) => !/:\s*(N\/A|NA|-|null)?\s*$/i.test(r)).join('\n');
  return { main: main.trim(), extra: extra || null };
}

const roleLabel = (role?: string | null) =>
  role ? role.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : null;

const RAIL = 34;
const NODE = 28;

function LogEntry({
  t,
  log,
  first,
  last,
  onOpen,
}: {
  t: StaffTheme;
  log: LeadLog;
  first: boolean;
  last: boolean;
  onOpen: OpenFile;
}) {
  const kind = logKind(log);
  const c = hueOf(t, kind.hue);
  const { main, extra } = splitAction(log.action);
  const by = cleanName(log.created_by?.name) ?? 'System';
  const role = roleLabel(log.created_by?.role);
  const files: LeadFile[] = (log.docs ?? []).map((x) => ({
    id: x.id,
    name: x.original_name ?? 'File',
    url: x.signedUrl ?? null,
  }));
  const time = new Date(log.created_at).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <View className="flex-row">
      {/* Timeline rail */}
      <View style={{ width: RAIL }} className="items-center">
        {!first ? (
          <View
            className="absolute top-0 w-[2px]"
            style={{ height: 10, backgroundColor: t.border }}
          />
        ) : null}
        {!last ? (
          <View
            className="absolute bottom-0 w-[2px]"
            style={{ top: 10 + NODE, backgroundColor: t.border }}
          />
        ) : null}
        <View
          className="mt-2.5 items-center justify-center rounded-full"
          style={{
            width: NODE,
            height: NODE,
            backgroundColor: t.isDark ? withAlpha(c, 0.22) : withAlpha(c, 0.13),
            borderWidth: 2,
            borderColor: t.background,
          }}
        >
          <Glyph d={kind.glyph} color={c} size={13} />
        </View>
      </View>

      {/* Card */}
      <View
        className="mb-2.5 ml-1.5 flex-1 rounded-[18px] px-3.5 pb-3 pt-3"
        style={{
          backgroundColor: t.surface,
          borderWidth: t.isDark ? 1 : 0,
          borderColor: t.border,
        }}
      >
        <View className="mb-1.5 flex-row items-center">
          <View
            className="rounded-md px-1.5 py-0.5"
            style={{ backgroundColor: withAlpha(c, t.isDark ? 0.22 : 0.11) }}
          >
            <Text className="font-madefor-semibold text-[10.5px]" style={{ color: c }}>
              {kind.label}
            </Text>
          </View>
          <View className="flex-1" />
          <Text className="font-madefor-medium text-[11.5px]" style={{ color: t.textMuted }}>
            {time}
          </Text>
        </View>

        <Text
          selectable
          className="font-madefor-medium text-[14px] leading-[20px]"
          style={{ color: t.text }}
        >
          {main}
        </Text>
        {extra ? (
          <View
            className="mt-2 rounded-xl px-2.5 py-2"
            style={{ backgroundColor: withAlpha(t.text, t.isDark ? 0.06 : 0.035) }}
          >
            <Text
              selectable
              className="font-madefor text-[12.5px] leading-[18px]"
              style={{ color: t.textMuted }}
            >
              {extra}
            </Text>
          </View>
        ) : null}

        {files.length ? (
          <View className="mt-2">
            <FileList t={t} files={files} onOpen={onOpen} />
          </View>
        ) : null}

        <View
          className="mt-2.5 flex-row items-center pt-2.5"
          style={{ borderTopWidth: 1, borderTopColor: t.border }}
        >
          <View
            className="mr-2 h-6 w-6 items-center justify-center rounded-full"
            style={{ backgroundColor: withAlpha(hueOf(t, 'blue'), t.isDark ? 0.26 : 0.14) }}
          >
            <Text className="font-sora-semibold text-[9px]" style={{ color: hueOf(t, 'blue') }}>
              {initials(by)}
            </Text>
          </View>
          <Text
            numberOfLines={1}
            className="flex-shrink font-madefor-semibold text-[12.5px]"
            style={{ color: t.text }}
          >
            {by}
          </Text>
          {role ? (
            <Text
              numberOfLines={1}
              className="ml-1.5 flex-shrink font-madefor text-[12px]"
              style={{ color: t.textMuted }}
            >
              · {role}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function HistoryTab({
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
  const [type, setType] = useState<'all' | HistoryType>('all');
  const q = useLeadLogs(vendorId, leadId, type === 'all' ? undefined : type);
  const logs = useMemo(() => q.data?.pages.flatMap((p) => p.data ?? []) ?? [], [q.data]);

  const [today] = useState(() => new Date().toDateString());
  const [yesterday] = useState(() => new Date(Date.now() - 86_400_000).toDateString());

  // Group by day, newest first (the API's order).
  const days = useMemo(() => {
    const out: { day: string; items: typeof logs }[] = [];
    for (const log of logs) {
      const ds = new Date(log.created_at).toDateString();
      const day =
        ds === today ? 'Today' : ds === yesterday ? 'Yesterday' : (fmtDate(log.created_at) ?? '—');
      const last = out[out.length - 1];
      if (last?.day === day) last.items.push(log);
      else out.push({ day, items: [log] });
    }
    return out;
  }, [logs, today, yesterday]);

  return (
    <View>
      <HistoryFilters t={t} value={type} onChange={setType} />
      {q.isLoading ? (
        <Loading t={t} />
      ) : q.isError ? (
        <Empty t={t} title="Couldn’t load history" onRetry={() => void q.refetch()} />
      ) : !logs.length ? (
        <Empty t={t} glyph={ICON.history} title="No history yet" />
      ) : (
        <>
          {days.map((d) => (
            <View key={d.day} className="mb-2">
              <View className="mb-2.5 flex-row items-center">
                <View
                  className="rounded-full px-2.5 py-1"
                  style={{ backgroundColor: withAlpha(t.text, t.isDark ? 0.1 : 0.06) }}
                >
                  <Text
                    className="font-madefor-semibold text-[11.5px] tracking-[0.3px]"
                    style={{ color: t.text }}
                  >
                    {d.day}
                  </Text>
                </View>
                <View className="ml-2 h-px flex-1" style={{ backgroundColor: t.border }} />
                <Text className="ml-2 font-madefor text-[11.5px]" style={{ color: t.textMuted }}>
                  {d.items.length} {d.items.length === 1 ? 'update' : 'updates'}
                </Text>
              </View>
              {d.items.map((log, i) => (
                <LogEntry
                  key={log.id}
                  t={t}
                  log={log}
                  first={i === 0}
                  last={i === d.items.length - 1}
                  onOpen={onOpen}
                />
              ))}
            </View>
          ))}
          {q.hasNextPage ? (
            <Pressable
              onPress={() => void q.fetchNextPage()}
              disabled={q.isFetchingNextPage}
              accessibilityRole="button"
              className="mt-1 items-center active:opacity-70"
            >
              <View className="rounded-full px-4 py-2.5" style={{ backgroundColor: t.surface }}>
                {q.isFetchingNextPage ? (
                  <ActivityIndicator color={t.textMuted} />
                ) : (
                  <Text className="font-madefor-semibold text-[13px]" style={{ color: t.text }}>
                    Load older history
                  </Text>
                )}
              </View>
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );
}

// ─── Payments ───────────────────────────────────────────────────────────────

const STAGE_NAME: Record<string, string> = {
  'initial-site-measurement': 'Site Measurement',
  'designing-stage': 'Designing',
  'booking-stage': 'Booking',
  'final-measurement-stage': 'Final Measurement',
  'client-documentation-stage': 'Client Documentation',
  'client-approval-stage': 'Client Approval',
  'tech-check-stage': 'Tech Check',
  'order-login-stage': 'Order Login',
  'production-stage': 'Production',
  'ready-to-dispatch-stage': 'Ready To Dispatch',
  'site-readiness-stage': 'Site Readiness',
  'dispatch-planning-stage': 'Dispatch Planning',
  'dispatch-stage': 'Dispatch',
  'under-installation-stage': 'Under Installation',
  'final-handover-stage': 'Final Handover',
  'project-completed': 'Project Completed',
};

const stageName = (s: string | null) =>
  s ? (STAGE_NAME[s] ?? s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())) : null;

export function PaymentsTab({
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
  const q = usePaymentRecords(vendorId, leadId);
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError || !q.data)
    return <Empty t={t} title="Couldn’t load payments" onRetry={() => void q.refetch()} />;
  const f = q.data.project_finance;
  const logs = q.data.payment_logs ?? [];
  // Same totals as the web's Project Finance Summary.
  const total = Number(f?.total_project_amount ?? 0);
  const received = logs.reduce((s, l) => s + Number(l.amount || 0), 0);
  const pending = Math.max(total - received, 0);

  return (
    <View>
      <StatGrid
        t={t}
        items={[
          { label: 'Total Project', value: rupees(total), hue: 'blue' },
          { label: 'MRP Value', value: rupees(f?.mrp_value), hue: 'violet' },
          { label: 'Booking Amount', value: rupees(f?.booking_amount), hue: 'aqua' },
          { label: 'Amount Received', value: rupees(received), hue: 'green' },
          { label: 'Pending Amount', value: rupees(pending), hue: 'orange' },
        ]}
      />
      <Card t={t} title="Payment Logs" glyph={ICON.rupee} hue="green">
        {logs.length ? (
          logs.map((l, i) => {
            const file: LeadFile | null =
              l.payment_file && (l.payment_file.signed_url || l.payment_file.signedUrl)
                ? {
                    id: `p-${l.id}`,
                    name: l.payment_file.doc_og_name ?? 'Payment proof',
                    url: l.payment_file.signed_url ?? l.payment_file.signedUrl ?? null,
                  }
                : null;
            return (
              <View
                key={l.id}
                className="py-3"
                style={i ? { borderTopWidth: 1, borderTopColor: t.border } : undefined}
              >
                <View className="flex-row items-center">
                  <Text
                    className="flex-1 font-sora-semibold text-[16px]"
                    style={{ color: t.text, fontVariant: ['tabular-nums'] }}
                  >
                    {rupees(l.amount)}
                  </Text>
                  <Text className="font-madefor text-[12.5px]" style={{ color: t.textMuted }}>
                    {fmtDate(l.payment_date) ?? '—'}
                  </Text>
                </View>
                <Text className="mt-0.5 font-madefor text-[12.5px]" style={{ color: t.textMuted }}>
                  {[stageName(l.status_type), cleanName(l.entered_by)].filter(Boolean).join(' · ')}
                </Text>
                {l.payment_text && l.payment_text !== 'N/A' ? (
                  <Text
                    selectable
                    className="mt-1 font-madefor text-[13.5px] leading-[19px]"
                    style={{ color: t.text }}
                  >
                    {l.payment_text}
                  </Text>
                ) : null}
                {file ? (
                  <Pressable
                    onPress={() => onOpen(file)}
                    accessibilityRole="button"
                    className="mt-1.5 flex-row items-center active:opacity-60"
                  >
                    <Glyph d={ICON.file} color={hueOf(t, 'blue')} size={14} />
                    <Text
                      className="ml-1 font-madefor-semibold text-[13px]"
                      style={{ color: hueOf(t, 'blue') }}
                    >
                      View payment proof
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })
        ) : (
          <Text className="pb-3 pt-1 font-madefor text-[13.5px]" style={{ color: t.textMuted }}>
            No payments recorded yet.
          </Text>
        )}
      </Card>
    </View>
  );
}

// ─── Documents ──────────────────────────────────────────────────────────────

type DocGroup = 'leads' | 'project' | 'production' | 'installation';

const DOC_GROUPS: { key: DocGroup; title: string; hue: Hue }[] = [
  { key: 'leads', title: 'Leads', hue: 'blue' },
  { key: 'project', title: 'Project', hue: 'violet' },
  { key: 'production', title: 'Production', hue: 'amber' },
  { key: 'installation', title: 'Installation', hue: 'green' },
];

const DOC_STAGES: { id: string; label: string; glyph: string; group: DocGroup }[] = [
  { id: 'ism', label: 'Initial Site Measurement', glyph: ICON.ruler, group: 'leads' },
  { id: 'bookingDone', label: 'Booking Done Documents', glyph: ICON.file, group: 'leads' },
  { id: 'finalMeasurement', label: 'Final Measurement', glyph: ICON.ruler, group: 'project' },
  { id: 'clientDoc', label: 'Client Documentation', glyph: ICON.folder, group: 'project' },
  { id: 'clientApproval', label: 'Client Approval', glyph: ICON.check, group: 'project' },
  { id: 'techCheck', label: 'Tech Check', glyph: ICON.check, group: 'production' },
  { id: 'orderLogin', label: 'Order Login', glyph: ICON.file, group: 'production' },
  { id: 'production', label: 'Production', glyph: ICON.building, group: 'production' },
  { id: 'siteReadiness', label: 'Site Readiness', glyph: ICON.pin, group: 'installation' },
  { id: 'dispatch', label: 'Dispatch Stage', glyph: ICON.file, group: 'installation' },
  {
    id: 'underInstallation',
    label: 'Under Installation',
    glyph: ICON.building,
    group: 'installation',
  },
  { id: 'finalHandover', label: 'Final Handover', glyph: ICON.handshake, group: 'installation' },
];

const DOC_HUES: Hue[] = ['violet', 'blue', 'amber', 'green', 'aqua', 'orange'];

export function DocumentsTab({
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
  const q = useLeadDocuments(vendorId, leadId);
  const stages = useMemo(() => {
    const byId = new Map((q.data ?? []).map((s) => [s.stageId, s]));
    return DOC_STAGES.map((s, i) => ({
      ...s,
      hue: DOC_HUES[i % DOC_HUES.length],
      files: stageFiles(byId.get(s.id)),
    })).filter((s) => s.files.length);
  }, [q.data]);
  const groups = DOC_GROUPS.filter((g) => stages.some((s) => s.group === g.key));
  // Start on the latest group that has files, with its latest stage open.
  const [picked, setPicked] = useState<DocGroup | null>(null);
  const [open, setOpen] = useState<string[] | null>(null);
  const group = picked ?? groups[groups.length - 1]?.key;
  const inGroup = stages.filter((s) => s.group === group);
  const openIds = open ?? (inGroup.length ? [inGroup[inGroup.length - 1].id] : []);

  if (q.isLoading) return <Loading t={t} />;
  if (q.isError)
    return <Empty t={t} title="Couldn’t load documents" onRetry={() => void q.refetch()} />;
  const total = stages.reduce((n, s) => n + s.files.length, 0);
  if (!total) return <Empty t={t} glyph={ICON.folder} title="No documents yet" />;

  return (
    <View>
      <GroupSwitcher
        t={t}
        groups={groups}
        value={group}
        onChange={(g) => {
          const list = stages.filter((s) => s.group === g);
          const last = list[list.length - 1].id;
          setPicked(g);
          setOpen(openIds.includes(last) ? openIds : [...openIds, last]);
        }}
      />
      <Text className="mb-2 ml-1 font-madefor text-[13px]" style={{ color: t.textMuted }}>
        {total} {total === 1 ? 'file' : 'files'} across {stages.length}{' '}
        {stages.length === 1 ? 'stage' : 'stages'}
      </Text>
      {inGroup.map((s) => {
        const expanded = openIds.includes(s.id);
        return (
          <View key={s.id} className="mb-2.5">
            <AccordionHeader
              t={t}
              title={s.label}
              subtitle={`${s.files.length} ${s.files.length === 1 ? 'file' : 'files'}`}
              expanded={expanded}
              onPress={() =>
                setOpen(expanded ? openIds.filter((x) => x !== s.id) : [...openIds, s.id])
              }
              leading={
                <RoundBadge t={t} hue={s.hue}>
                  <Glyph d={s.glyph} color={hueOf(t, s.hue)} size={14} />
                </RoundBadge>
              }
            />
            {expanded ? (
              <Animated.View
                entering={FadeIn.duration(180)}
                className="mt-2.5 rounded-2xl px-3.5 pb-1 pt-3"
                style={{ backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}
              >
                <FileList t={t} files={s.files} onOpen={onOpen} />
              </Animated.View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

// ─── To-Do tasks ────────────────────────────────────────────────────────────

export function TodoTab({
  t,
  vendorId,
  leadId,
}: {
  t: StaffTheme;
  vendorId: number;
  leadId: number;
}) {
  // Captured once so overdue flags stay stable while the tab is open.
  const [now] = useState(() => Date.now());
  const q = useLeadTasks(vendorId, leadId);
  if (q.isLoading) return <Loading t={t} />;
  if (q.isError)
    return <Empty t={t} title="Couldn’t load tasks" onRetry={() => void q.refetch()} />;
  const tasks = [...(q.data ?? [])].sort(
    (a, b) => +new Date(a.due_date ?? 0) - +new Date(b.due_date ?? 0),
  );
  if (!tasks.length)
    return (
      <Empty
        t={t}
        glyph={ICON.todo}
        title="No open tasks"
        body="This lead has no pending to-dos."
      />
    );
  return (
    <View>
      {tasks.map((task) => {
        const due = task.due_date ? new Date(task.due_date).getTime() : null;
        const overdue = due !== null && due < now;
        const c = hueOf(t, overdue ? 'orange' : 'blue');
        return (
          <Card
            key={task.id}
            t={t}
            title={task.task_type}
            glyph={ICON.todo}
            hue={overdue ? 'orange' : 'blue'}
          >
            <Field t={t} first label="Due">
              <View className="mt-0.5 flex-row items-center">
                <Text className="font-madefor-medium text-[14px]" style={{ color: t.text }}>
                  {fmtDateTime(task.due_date) ?? '—'}
                </Text>
                {overdue ? (
                  <View
                    className="ml-2 rounded-md px-1.5 py-0.5"
                    style={{ backgroundColor: withAlpha(c, t.isDark ? 0.24 : 0.12) }}
                  >
                    <Text className="font-madefor-semibold text-[11px]" style={{ color: c }}>
                      Overdue
                    </Text>
                  </View>
                ) : null}
              </View>
            </Field>
            <Field t={t} label="Assigned To" value={cleanName(task.user?.user_name)} />
            <Field t={t} label="Stage" value={stageName(task.lead_stage)} />
            <Field t={t} label="Created By" value={cleanName(task.createdBy?.user_name)} />
            {task.remark ? <Field t={t} stacked label="Remark" value={task.remark} /> : null}
          </Card>
        );
      })}
    </View>
  );
}

// ─── Internal lead chat ─────────────────────────────────────────────────────

export function ChatTab({
  t,
  vendorId,
  leadId,
  userId,
  active,
  onOpen,
}: {
  t: StaffTheme;
  vendorId: number;
  leadId: number;
  userId: number;
  /** Poll for new messages only while the tab is on screen. */
  active: boolean;
  onOpen: OpenFile;
}) {
  const insets = useSafeAreaInsets();
  const room = useLeadChatRoom(leadId);
  const create = useCreateLeadChatRoom(leadId, userId);
  const messages = useLeadChatMessages(vendorId, leadId, active && room.data === true);
  const send = useSendLeadChatMessage(vendorId, leadId, userId);
  const [text, setText] = useState('');

  if (room.isLoading) return <Loading t={t} />;
  if (room.isError)
    return <Empty t={t} title="Couldn’t load the chat" onRetry={() => void room.refetch()} />;
  if (!room.data)
    return (
      <View className="flex-1 px-4">
        <Empty
          t={t}
          glyph={ICON.chat}
          title="No chat for this lead yet"
          body="Start a chat so the team working on this lead can talk here."
        />
        <Pressable
          onPress={() => create.mutate()}
          disabled={create.isPending}
          accessibilityRole="button"
          className="items-center active:opacity-70"
        >
          <View className="rounded-full px-5 py-3" style={{ backgroundColor: t.brand }}>
            {create.isPending ? (
              <ActivityIndicator color={t.brandText} />
            ) : (
              <Text className="font-madefor-semibold text-[14px]" style={{ color: t.brandText }}>
                Start chat
              </Text>
            )}
          </View>
        </Pressable>
      </View>
    );

  const submit = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(body, { onSuccess: () => setText('') });
  };

  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1">
      <FlatList
        inverted
        data={messages.data ?? []}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, flexGrow: 1 }}
        keyboardDismissMode="interactive"
        renderItem={({ item, index }) => {
          const list = messages.data ?? [];
          // Inverted: the next item is the older message.
          const older = list[index + 1];
          const sameSender = older?.sender_id === item.sender_id;
          return (
            <Bubble
              t={t}
              msg={item}
              mine={item.sender_id === userId}
              showName={!sameSender}
              onOpen={onOpen}
            />
          );
        }}
        ListEmptyComponent={
          messages.isLoading ? (
            <Loading t={t} />
          ) : (
            // Inverted lists flip their children; flip back.
            <View style={{ transform: [{ scaleY: -1 }] }}>
              <Empty
                t={t}
                glyph={ICON.chat}
                title="No messages yet"
                body="Say hello to the team."
              />
            </View>
          )
        }
      />
      <View
        className="flex-row items-end px-3 pt-2"
        style={{
          paddingBottom: Math.max(insets.bottom, 10),
          backgroundColor: t.background,
          borderTopWidth: 1,
          borderTopColor: t.border,
        }}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Message the team…"
          placeholderTextColor={t.textMuted}
          multiline
          accessibilityLabel="Message"
          className="mr-2 max-h-[120px] flex-1 rounded-[22px] px-4 py-2.5 font-madefor text-[15px]"
          style={{ backgroundColor: t.surface, color: t.text, minHeight: 44 }}
        />
        <Pressable
          onPress={submit}
          disabled={!text.trim() || send.isPending}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          className="active:opacity-70"
        >
          <View
            className="h-11 w-11 items-center justify-center rounded-full"
            style={{ backgroundColor: t.brand, opacity: text.trim() ? 1 : 0.4 }}
          >
            {send.isPending ? (
              <ActivityIndicator color={t.brandText} />
            ) : (
              <Glyph d={ICON.send} color={t.brandText} size={18} />
            )}
          </View>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({
  t,
  msg,
  mine,
  showName,
  onOpen,
}: {
  t: StaffTheme;
  msg: LeadChatMessage;
  mine: boolean;
  showName: boolean;
  onOpen: OpenFile;
}) {
  const files: LeadFile[] = (msg.attachments ?? []).map((a) => ({
    id: a.id,
    name: a.doc_og_name,
    url: a.signed_url,
  }));
  const name = cleanName(msg.sender?.user_name) ?? 'Someone';
  return (
    <View
      className={`${showName ? 'mt-2.5' : 'mt-1'} max-w-[82%] ${mine ? 'self-end' : 'self-start'}`}
    >
      {showName && !mine ? (
        <Text
          className="mb-0.5 ml-2 font-madefor-semibold text-[11.5px]"
          style={{ color: t.textMuted }}
        >
          {name}
          {msg.sender?.role ? ` · ${msg.sender.role}` : ''}
        </Text>
      ) : null}
      <View
        className="rounded-[18px] px-3.5 py-2"
        style={{
          backgroundColor: mine ? t.brand : t.surface,
          borderWidth: !mine && t.isDark ? 1 : 0,
          borderColor: t.border,
        }}
      >
        {msg.reply_to ? (
          <View
            className="mb-1.5 rounded-lg px-2 py-1"
            style={{ backgroundColor: mine ? 'rgba(255,255,255,0.16)' : t.muted }}
          >
            <Text
              numberOfLines={1}
              className="font-madefor-semibold text-[11.5px]"
              style={{ color: mine ? t.brandText : t.textMuted }}
            >
              {cleanName(msg.reply_to.sender_name)}
            </Text>
            <Text
              numberOfLines={2}
              className="font-madefor text-[12.5px]"
              style={{ color: mine ? t.brandText : t.text }}
            >
              {msg.reply_to.message_text ?? msg.reply_to.attachment_name ?? 'Attachment'}
            </Text>
          </View>
        ) : null}
        {files.length ? (
          <View style={{ minWidth: 200 }}>
            <FileList t={t} files={files} onOpen={onOpen} />
          </View>
        ) : null}
        {msg.message_text ? (
          <Text
            selectable
            className="font-madefor text-[15px] leading-[21px]"
            style={{ color: mine ? t.brandText : t.text }}
          >
            {msg.message_text}
          </Text>
        ) : null}
        <Text
          className="mt-0.5 self-end font-madefor text-[10.5px]"
          style={{ color: mine ? t.brandText : t.textMuted, opacity: 0.7 }}
        >
          {new Date(msg.created_at).toLocaleString('en-IN', {
            day: 'numeric',
            month: 'short',
            hour: 'numeric',
            minute: '2-digit',
          })}
        </Text>
      </View>
    </View>
  );
}
