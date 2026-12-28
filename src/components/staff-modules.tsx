import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  type SharedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { FranchiseSheet, isDashboardUser } from '@/components/staff-dashboard';
import { StaffSheet } from '@/components/staff-sheet';
import { useFranchises } from '@/lib/staff-dashboard-api';
import type { LeadSource } from '@/lib/staff-leads-api';
import {
  type LeadStatKey,
  type LeadStats,
  type MiscStatusCounts,
  useActiveComplaintsCount,
  useLeadStats,
  useMiscStatusCounts,
} from '@/lib/staff-modules-api';
import { type StaffTheme, useStaffTheme, withAlpha } from '@/lib/staff-theme';
import type { User } from '@/store/auth-slice';

// The web CRM sidebar (VLOQ-CRM-FRONTEND app-sidebar.tsx / nav-main.tsx) for the
// app's Modules tab: quick-access tiles for the top-level items, then the
// workflow groups as an accordion with a tree line and per-stage counts.

// ─── Glyphs (Lucide, 24×24 stroke) ──────────────────────────────────────────

export const G = {
  broadcast: 'm3 11 18-5v12L3 14v-3zM11.6 16.8a3 3 0 1 1-5.8-1.6',
  complaints: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM12 7v2M12 13h.01',
  reports: 'M3 3v18h18M18 17V9M13 17V5M8 17v-3',
  task: 'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11h4M12 16h4M8 11h.01M8 16h.01',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  handshake:
    'm11 17 2 2a1 1 0 1 0 3-3M14 14l2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4M21 3l1 11h-2M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8',
  magnet:
    'm6 15-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15M5 8l4 4M12 15l4 4',
  notebook:
    'M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4M2 6h4M2 10h4M2 14h4M2 18h4M21.38 5.63a1 1 0 1 0-3-3l-5.01 5.01a2 2 0 0 0-.51.85l-.84 2.87a.5.5 0 0 0 .62.62l2.87-.84a2 2 0 0 0 .85-.51z',
  hardHat:
    'M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5M14 6a6 6 0 0 1 6 6v3M4 15v-3a6 6 0 0 1 6-6M2 15h20v2a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z',
  factory:
    'M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM17 18h1M12 18h1M7 18h1',
  truck:
    'M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  alert:
    'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01',
  wrench:
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
  x: 'M18 6 6 18M6 6l12 12',
  chevronDown: 'm6 9 6 6 6-6',
  chevronRight: 'm9 18 6-6-6-6',
  sparkle: 'M12 3l1.9 5.8L20 10.7l-5.1 3.7L16.8 21 12 17.3 7.2 21l1.9-6.6L4 10.7l6.1-1.9Z',
} as const;

export function Glyph({ d, color, size = 18 }: { d: string; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d={d} stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// ─── Hues (same validated steps as the dashboard) ───────────────────────────

export const HUE = {
  blue: { light: '#257de0', dark: '#338ced' },
  violet: { light: '#6a4ce2', dark: '#9887ef' },
  amber: { light: '#f2a600', dark: '#d28e05' },
  green: { light: '#008a17', dark: '#0aac23' },
  aqua: { light: '#00b894', dark: '#00a888' },
  orange: { light: '#f47230', dark: '#e76624' },
} as const;
export type Hue = keyof typeof HUE;
const hue = (t: StaffTheme, h: Hue) => (t.isDark ? HUE[h].dark : HUE[h].light);

// ─── Menu model ─────────────────────────────────────────────────────────────

interface Counts {
  stats?: LeadStats;
  misc?: MiscStatusCounts;
  complaints?: number;
}

interface ModuleLeaf {
  title: string;
  count?: (c: Counts) => number | undefined;
  /** Where its leads list comes from; items without one show the "coming soon" sheet. */
  source?: LeadSource;
}

interface ModuleItem extends ModuleLeaf {
  key: string;
  glyph: string;
  hue: Hue;
  hint?: string;
  items?: ModuleLeaf[];
}

const stat =
  (k: LeadStatKey) =>
  (c: Counts): number | undefined =>
    c.stats ? Number(c.stats[k] ?? 0) : undefined;
const misc =
  (k: keyof MiscStatusCounts) =>
  (c: Counts): number | undefined =>
    c.misc ? Number(c.misc[k] ?? 0) : undefined;

const userTypeOf = (user: User) =>
  String((user.user_type as { user_type?: string })?.user_type ?? '')
    .toLowerCase()
    .replace(/[_\s]+/g, '-');

const MISC_ROLES = [
  'admin',
  'super-admin',
  'auditor',
  'backend',
  'factory',
  'factory-admin',
  'site-supervisor',
  'head-site-supervisor',
  'miscellaneous',
];
const COMPLAINT_ROLES = [
  'super-admin',
  'head-site-supervisor',
  'site-supervisor',
  'sales-executive',
];

/** Same visibility rules as the web sidebar's main CRM section. */
function buildMenu(user: User) {
  const v = (user.vendor ?? {}) as Record<string, unknown>;
  const type = userTypeOf(user);
  const onlineLeads = v.is_online_lead_feature_enabled === true;
  const merged = v.isClientDocsAndApprovalMerged === true;
  const flags = {
    broadcast: v.is_broadcast_enabled === true,
    complaints: v.is_client_complaints_enabled === true && COMPLAINT_ROLES.includes(type),
    misc: v.is_miscellaneous_enabled === true && MISC_ROLES.includes(type),
  };

  const quick: ModuleItem[] = [
    ...(flags.broadcast
      ? [
          {
            key: 'broadcast',
            title: 'Broadcast',
            glyph: G.broadcast,
            hue: 'violet' as Hue,
            hint: 'Announcements',
          },
        ]
      : []),
    ...(flags.complaints
      ? [
          {
            key: 'complaints',
            title: 'Complaints',
            glyph: G.complaints,
            hue: 'orange' as Hue,
            hint: 'Active',
            count: (c: Counts) => c.complaints,
          },
        ]
      : []),
    { key: 'reports', title: 'CRM Reports', glyph: G.reports, hue: 'aqua', hint: 'Insights' },
    {
      key: 'tasks',
      title: 'My Task',
      glyph: G.task,
      hue: 'amber',
      hint: 'Assigned to you',
      count: stat('total_my_tasks'),
    },
    ...(['admin', 'super-admin', 'auditor'].includes(type)
      ? [
          {
            key: 'overall',
            title: 'Overall Leads',
            glyph: G.users,
            hue: 'blue' as Hue,
            hint: 'All stages',
            count: stat('total_overall_leads'),
            source: { kind: 'stage' as const, tag: 'ALL', activityStatus: 'onGoing' },
          },
        ]
      : []),
    {
      key: 'delivered',
      title: 'Delivered Projects',
      glyph: G.handshake,
      hue: 'green',
      hint: 'Completed',
      count: stat('total_project_completed_stage_leads'),
      source: { kind: 'stage' as const, tag: 'Type 17', includeComplaintPlaceholders: true },
    },
    ...(onlineLeads && type !== 'sales-executive'
      ? [
          {
            key: 'pool',
            title: 'Lead Pool',
            glyph: G.magnet,
            hue: 'violet' as Hue,
            hint: 'Unassigned',
            count: stat('total_lead_pool'),
          },
        ]
      : []),
  ];

  const workflow: ModuleItem[] = [
    {
      key: 'leads',
      title: 'Leads',
      glyph: G.notebook,
      hue: 'blue',
      hint: 'Enquiry → Booking',
      items: [
        {
          title: onlineLeads ? 'Online Lead' : 'Draft Lead',
          count: stat('total_draft_leads'),
          source: { kind: 'draft' as const },
        },
        {
          title: 'Open Leads',
          count: stat('total_open_leads'),
          source: { kind: 'stage' as const, tag: 'Type 1' },
        },
        {
          title: 'ISM Leads',
          count: stat('total_initial_site_measurement_leads'),
          source: { kind: 'stage' as const, tag: 'Type 2' },
        },
        {
          title: 'Designing Stage',
          count: stat('total_designing_stage_leads'),
          source: { kind: 'stage' as const, tag: 'Type 3' },
        },
        {
          title: 'Booking Done',
          count: stat('total_booking_stage_leads'),
          source: { kind: 'stage' as const, tag: 'Type 4' },
        },
      ],
    },
    {
      key: 'project',
      title: 'Project',
      glyph: G.hardHat,
      hue: 'violet',
      hint: 'Measurement → Approval',
      items: [
        {
          title: 'FM Sites',
          count: stat('total_final_measurement_leads'),
          source: { kind: 'stage' as const, tag: 'Type 5' },
        },
        ...(merged
          ? [
              {
                title: 'Client Docs & Approval',
                count: (c: Counts) =>
                  c.stats
                    ? Number(c.stats.total_client_documentation_leads ?? 0) +
                      Number(c.stats.total_client_approval_leads ?? 0)
                    : undefined,
                source: { kind: 'stage' as const, tag: 'Type 6' },
              },
            ]
          : [
              {
                title: 'Client Documents',
                count: stat('total_client_documentation_leads'),
                source: { kind: 'stage' as const, tag: 'Type 6' },
              },
              {
                title: 'Client Approval',
                count: stat('total_client_approval_leads'),
                source: { kind: 'stage' as const, tag: 'Type 7' },
              },
            ]),
      ],
    },
    {
      key: 'production',
      title: 'Production',
      glyph: G.factory,
      hue: 'amber',
      hint: 'Tech check → RTD',
      items: [
        {
          title: 'Tech Check',
          count: stat('total_tech_check_leads'),
          source: { kind: 'stage' as const, tag: 'Type 8' },
        },
        {
          title: 'Order Login',
          count: stat('total_order_login_leads'),
          source: { kind: 'stage' as const, tag: 'Type 9' },
        },
        {
          title: 'Production',
          count: stat('total_production_stage_leads'),
          source: { kind: 'stage' as const, tag: 'Type 10' },
        },
        {
          title: 'RTD Sites',
          count: stat('total_ready_to_dispatch_leads'),
          source: { kind: 'stage' as const, tag: 'Type 11' },
        },
      ],
    },
    {
      key: 'execution',
      title: 'Execution',
      glyph: G.truck,
      hue: 'green',
      hint: 'Site readiness → Handover',
      items: [
        {
          title: 'Site Readiness',
          count: stat('total_site_readiness_stage_leads'),
          source: { kind: 'stage' as const, tag: 'Type 12' },
        },
        {
          title: 'Dispatch Planning',
          count: stat('total_dispatch_planning_stage_leads'),
          source: { kind: 'stage' as const, tag: 'Type 13' },
        },
        {
          title: 'Dispatch',
          count: stat('total_dispatch_stage_leads'),
          source: { kind: 'stage' as const, tag: 'Type 14' },
        },
        {
          title: 'Installation',
          count: stat('total_under_installation_stage_leads'),
          source: { kind: 'stage' as const, tag: 'Type 15' },
        },
        {
          title: 'Final Handover',
          count: stat('total_final_handover_stage_leads'),
          source: { kind: 'stage' as const, tag: 'Type 16' },
        },
      ],
    },
    ...(flags.misc
      ? [
          {
            key: 'misc',
            title: 'Miscellaneous',
            glyph: G.alert,
            hue: 'orange' as Hue,
            hint: 'Approval → Resolution',
            items: [
              {
                title: 'Awaiting Approval',
                count: misc('awaiting_approval'),
                source: { kind: 'misc' as const, status: 'awaiting_approval' },
              },
              {
                title: 'Misc Approved',
                count: misc('misc_approved'),
                source: { kind: 'misc' as const, status: 'misc_approved' },
              },
              {
                title: 'Under Process',
                count: misc('under_process'),
                source: { kind: 'misc' as const, status: 'under_process' },
              },
              {
                title: 'Ready To Dispatch',
                count: misc('rtd'),
                source: { kind: 'misc' as const, status: 'rtd' },
              },
              {
                title: 'Dispatch Scheduled',
                count: misc('dispatch_scheduled'),
                source: { kind: 'misc' as const, status: 'dispatch_scheduled' },
              },
              {
                title: 'Dispatched',
                count: misc('dispatched'),
                source: { kind: 'misc' as const, status: 'dispatched' },
              },
              {
                title: 'Resolved',
                count: misc('resolved'),
                source: { kind: 'misc' as const, status: 'resolved' },
              },
              {
                title: 'Rejected',
                count: misc('rejected'),
                source: { kind: 'misc' as const, status: 'rejected' },
              },
            ],
          },
        ]
      : []),
    {
      key: 'servicing',
      title: 'Servicing',
      glyph: G.wrench,
      hue: 'aqua',
      hint: 'After-sales service',
      count: stat('total_servicing_stage_leads'),
      source: { kind: 'stage' as const, tag: 'Type 17', pendingServices: true },
    },
  ];

  return { quick, workflow, type, wantsMisc: flags.misc, wantsComplaints: flags.complaints };
}

const groupTotal = (item: ModuleItem, c: Counts) => {
  if (!item.items) return item.count?.(c);
  const values = item.items.map((s) => s.count?.(c));
  if (values.every((n) => n === undefined)) return undefined;
  return values.reduce<number>((sum, n) => sum + (n ?? 0), 0);
};

const fmt = (n: number) => n.toLocaleString('en-IN');

// ─── Screen ─────────────────────────────────────────────────────────────────

type Selected = {
  title: string;
  group?: string;
  glyph: string;
  hue: Hue;
  count?: number;
  source?: LeadSource;
};

export function StaffModulesScreen({ user }: { user: User }) {
  const t = useStaffTheme();
  const padding = useTabScreenPadding();
  const reduced = useReducedMotion();
  const franchiseSheet = useRef<BottomSheetModal>(null);
  const detailSheet = useRef<BottomSheetModal>(null);

  const canPickFranchise = isDashboardUser(user);
  const [franchiseId, setFranchiseId] = useState<number | undefined>(
    canPickFranchise ? undefined : (user.franchise_id ?? undefined),
  );
  const franchises = useFranchises(canPickFranchise ? user.vendor_id : undefined);
  const franchiseName =
    franchises.data?.find((f) => f.id === franchiseId)?.franchise_name ?? 'Overall';

  const menu = useMemo(() => buildMenu(user), [user]);
  const stats = useLeadStats(user.vendor_id, user.id, franchiseId);
  const miscQ = useMiscStatusCounts(user.vendor_id, menu.type, user.id, menu.wantsMisc);
  const complaintsQ = useActiveComplaintsCount(user.vendor_id, menu.wantsComplaints);
  const counts: Counts = { stats: stats.data, misc: miscQ.data, complaints: complaintsQ.data };

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>('leads');
  const [selected, setSelected] = useState<Selected | null>(null);

  const q = query.trim().toLowerCase();
  const quick = q ? menu.quick.filter((m) => m.title.toLowerCase().includes(q)) : menu.quick;
  const workflow = q
    ? menu.workflow
        .map((g) => {
          if (g.title.toLowerCase().includes(q)) return g;
          const items = g.items?.filter((s) => s.title.toLowerCase().includes(q));
          return items?.length ? { ...g, items } : null;
        })
        .filter((g): g is ModuleItem => g !== null)
    : menu.workflow;

  const refreshing = stats.isRefetching || miscQ.isRefetching || complaintsQ.isRefetching;
  const refresh = () => {
    void stats.refetch();
    if (menu.wantsMisc) void miscQ.refetch();
    if (menu.wantsComplaints) void complaintsQ.refetch();
  };

  const select = (s: Selected) => {
    if (s.source) {
      router.push({
        pathname: '/project/leads',
        params: {
          title: s.title,
          group: s.group ?? '',
          hue: s.hue,
          glyph: s.glyph,
          source: JSON.stringify(s.source),
          franchiseId: franchiseId ? String(franchiseId) : '',
          franchiseName,
        },
      });
      return;
    }
    setSelected(s);
    detailSheet.current?.present();
  };

  const vendorName = user.vendor?.vendor_name ?? 'CRM';

  return (
    <View className="flex-1" style={{ backgroundColor: t.background }}>
      <ScrollView
        {...tabScrollProps}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ ...padding, paddingHorizontal: 16 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.textMuted} />
        }
      >
        {/* Header */}
        <View className="mb-4 flex-row items-end">
          <View className="flex-1 pr-3">
            <Text className="font-madefor text-[13px]" style={{ color: t.textMuted }}>
              {vendorName} · CRM Platform
            </Text>
            <Text
              className="font-sora-semibold text-[28px] tracking-[-0.8px]"
              style={{ color: t.text }}
            >
              Modules
            </Text>
          </View>
          {canPickFranchise ? (
            <Pressable
              onPress={() => franchiseSheet.current?.present()}
              accessibilityRole="button"
              accessibilityLabel={`Franchise: ${franchiseName}. Change`}
              className="active:opacity-70"
            >
              <View
                className="flex-row items-center rounded-full px-3.5 py-2"
                style={{ backgroundColor: t.surface }}
              >
                <Text
                  numberOfLines={1}
                  className="mr-1 max-w-[130px] font-madefor-semibold text-[13px]"
                  style={{ color: t.text }}
                >
                  {franchiseName}
                </Text>
                <Glyph d={G.chevronDown} color={t.text} size={15} />
              </View>
            </Pressable>
          ) : null}
        </View>

        {/* Search */}
        <View
          className="mb-5 flex-row items-center rounded-2xl px-3.5"
          style={{ backgroundColor: t.surface, height: 48 }}
        >
          <Glyph d={G.search} color={t.textMuted} size={18} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search menu…"
            placeholderTextColor={t.textMuted}
            autoCorrect={false}
            returnKeyType="search"
            className="ml-2.5 flex-1 font-madefor text-[15px]"
            style={{ color: t.text }}
            accessibilityLabel="Search modules"
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              className="active:opacity-60"
            >
              <View
                className="h-6 w-6 items-center justify-center rounded-full"
                style={{ backgroundColor: t.muted }}
              >
                <Glyph d={G.x} color={t.textMuted} size={13} />
              </View>
            </Pressable>
          ) : null}
        </View>

        {/* Hero: leads pipeline at a glance */}
        {!q ? (
          <Animated.View entering={reduced ? undefined : FadeInDown.duration(380)}>
            <HeroCard
              t={t}
              counts={counts}
              workflow={menu.workflow}
              franchiseName={franchiseName}
              onPhase={(key) => setOpen(key)}
            />
          </Animated.View>
        ) : null}

        {quick.length ? (
          <>
            <SectionLabel t={t} text="Quick access" />
            <View className="-mx-1.5 mb-5 flex-row flex-wrap">
              {quick.map((m, i) => (
                <Animated.View
                  key={m.key}
                  entering={reduced ? undefined : FadeInDown.duration(360).delay(40 * i)}
                  layout={reduced ? undefined : LinearTransition.duration(220)}
                  className="w-1/2 p-1.5"
                >
                  <QuickTile
                    t={t}
                    item={m}
                    count={m.count?.(counts)}
                    loading={!!m.count && m.count(counts) === undefined}
                    onPress={() =>
                      select({
                        title: m.title,
                        glyph: m.glyph,
                        hue: m.hue,
                        count: m.count?.(counts),
                        source: m.source,
                      })
                    }
                  />
                </Animated.View>
              ))}
            </View>
          </>
        ) : null}

        {workflow.length ? (
          <>
            <SectionLabel t={t} text="Workflow" />
            <View className="mb-4 rounded-[22px] p-2" style={{ backgroundColor: t.surface }}>
              {workflow.map((g, i) => (
                <WorkflowGroup
                  key={g.key}
                  t={t}
                  item={g}
                  index={i}
                  counts={counts}
                  open={!!q || open === g.key}
                  onToggle={() =>
                    g.items
                      ? setOpen((cur) => (cur === g.key ? null : g.key))
                      : select({
                          title: g.title,
                          glyph: g.glyph,
                          hue: g.hue,
                          count: g.count?.(counts),
                          source: g.source,
                        })
                  }
                  onLeaf={(leaf) =>
                    select({
                      title: leaf.title,
                      group: g.title,
                      glyph: g.glyph,
                      hue: g.hue,
                      count: leaf.count?.(counts),
                      source: leaf.source,
                    })
                  }
                />
              ))}
            </View>
          </>
        ) : null}

        {!quick.length && !workflow.length ? (
          <Animated.View
            entering={reduced ? undefined : FadeIn.duration(200)}
            className="items-center rounded-[22px] px-6 py-10"
            style={{ backgroundColor: t.surface }}
          >
            <Glyph d={G.search} color={t.textMuted} size={26} />
            <Text className="mt-3 font-sora-semibold text-[15px]" style={{ color: t.text }}>
              No modules match “{query.trim()}”
            </Text>
            <Text className="mt-1 font-madefor text-[13px]" style={{ color: t.textMuted }}>
              Try a stage name like “Dispatch” or “FM”.
            </Text>
          </Animated.View>
        ) : null}
      </ScrollView>

      {canPickFranchise ? (
        <FranchiseSheet
          sheetRef={franchiseSheet}
          t={t}
          franchises={franchises.data ?? []}
          loading={franchises.isLoading}
          value={franchiseId}
          onChange={(id) => {
            setFranchiseId(id);
            franchiseSheet.current?.dismiss();
          }}
        />
      ) : null}

      <ModuleDetailSheet sheetRef={detailSheet} t={t} selected={selected} />
    </View>
  );
}

// ─── Pieces ─────────────────────────────────────────────────────────────────

function SectionLabel({ t, text }: { t: StaffTheme; text: string }) {
  return (
    <Text
      className="mb-2.5 ml-1 font-madefor-semibold text-[12px] uppercase tracking-[1px]"
      style={{ color: t.textMuted }}
    >
      {text}
    </Text>
  );
}

// ─── "Your CRM at a glance" ─────────────────────────────────────────────────

interface Phase {
  key: string;
  title: string;
  hue: Hue;
  glyph: string;
  value: number;
}

function HeroCard({
  t,
  counts,
  workflow,
  franchiseName,
  onPhase,
}: {
  t: StaffTheme;
  counts: Counts;
  workflow: ModuleItem[];
  franchiseName: string;
  onPhase: (key: string) => void;
}) {
  const reduced = useReducedMotion();
  const s = counts.stats;
  // Always a dark card (like the Activity ring tiles), so the bright hue steps.
  const onCard = (h: Hue) => HUE[h].dark;
  const fg = '#FFFFFF';
  const sub = 'rgba(255,255,255,0.6)';
  const line = 'rgba(255,255,255,0.1)';

  const phases: Phase[] = workflow
    .filter((g) => g.key !== 'misc')
    .map((g) => ({
      key: g.key,
      title: g.title,
      hue: g.hue,
      glyph: g.glyph,
      value: groupTotal(g, counts) ?? 0,
    }));
  const inFlow = phases.reduce((sum, p) => sum + p.value, 0);
  const overall = s ? Number(s.total_overall_leads ?? 0) : undefined;
  const busiest = phases.reduce<Phase | null>((b, p) => (!b || p.value > b.value ? p : b), null);

  const progress = useSharedValue(0);
  useEffect(() => {
    if (!s) return;
    progress.value = 0;
    progress.value = reduced ? 1 : withTiming(1, { duration: 900 });
  }, [s, reduced, progress]);

  const chips: { label: string; value?: number; glyph: string; hue: Hue }[] = [
    {
      label: 'My tasks',
      value: s ? Number(s.total_my_tasks ?? 0) : undefined,
      glyph: G.task,
      hue: 'amber',
    },
    {
      label: 'Delivered',
      value: s ? Number(s.total_project_completed_stage_leads ?? 0) : undefined,
      glyph: G.handshake,
      hue: 'green',
    },
    {
      label: 'Lead pool',
      value: s ? Number(s.total_lead_pool ?? 0) : undefined,
      glyph: G.magnet,
      hue: 'violet',
    },
  ];

  return (
    <View
      className="mb-5 overflow-hidden rounded-[24px]"
      style={{
        backgroundColor: '#1C1C1E',
        borderWidth: t.isDark ? 1 : 0,
        borderColor: 'rgba(255,255,255,0.08)',
      }}
    >
      <View className="p-4 pb-3">
        {/* title row */}
        <View className="flex-row items-center">
          <Text className="flex-1 font-sora-semibold text-[15px]" style={{ color: fg }}>
            Your CRM at a glance
          </Text>
          <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: line }}>
            <Text
              numberOfLines={1}
              className="max-w-[120px] font-madefor-medium text-[11px]"
              style={{ color: fg }}
            >
              {franchiseName}
            </Text>
          </View>
        </View>

        <View className="mt-3 flex-row items-center">
          {/* ring */}
          <View>
            <PhaseRing
              phases={phases.map((p) => ({ key: p.key, value: p.value, color: onCard(p.hue) }))}
              total={inFlow}
              progress={progress}
            />
            <View className="absolute inset-0 items-center justify-center">
              <Text
                className="font-sora-bold text-[26px] tracking-[-0.8px]"
                style={{ color: fg, fontVariant: ['tabular-nums'] }}
              >
                {overall === undefined ? '–' : fmt(overall)}
              </Text>
              <Text className="font-madefor text-[11px]" style={{ color: sub }}>
                overall leads
              </Text>
            </View>
          </View>

          {/* legend: tap to open that group below */}
          <View className="ml-4 flex-1">
            {phases.map((p) => {
              const pct = inFlow ? Math.round((p.value / inFlow) * 100) : 0;
              const top = busiest?.key === p.key && p.value > 0;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => onPhase(p.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.title}: ${p.value} leads, ${pct} percent. Show`}
                  className="active:opacity-60"
                >
                  <View className="flex-row items-center py-[5px]">
                    <View
                      className="mr-2 h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: onCard(p.hue) }}
                    />
                    <Text
                      numberOfLines={1}
                      className={`flex-1 text-[13px] ${top ? 'font-madefor-semibold' : 'font-madefor'}`}
                      style={{ color: top ? fg : sub }}
                    >
                      {p.title}
                    </Text>
                    <Text
                      className="font-madefor-semibold text-[14px]"
                      style={{ color: top ? onCard(p.hue) : fg, fontVariant: ['tabular-nums'] }}
                    >
                      {s ? fmt(p.value) : '–'}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* stat chips */}
      <View className="flex-row border-t px-2 py-3" style={{ borderTopColor: line }}>
        {chips.map((c, i) => (
          <View
            key={c.label}
            className="flex-1 flex-row items-center px-2"
            style={i ? { borderLeftWidth: 1, borderLeftColor: line } : undefined}
          >
            <View
              className="mr-2 h-8 w-8 items-center justify-center rounded-[10px]"
              style={{ backgroundColor: withAlpha(onCard(c.hue), 0.22) }}
            >
              <Glyph d={c.glyph} color={onCard(c.hue)} size={15} />
            </View>
            <View className="flex-1">
              <Text
                className="font-sora-semibold text-[15px]"
                style={{ color: fg, fontVariant: ['tabular-nums'] }}
              >
                {c.value === undefined ? '–' : fmt(c.value)}
              </Text>
              <Text numberOfLines={1} className="font-madefor text-[11px]" style={{ color: sub }}>
                {c.label}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const RING = 136;
const STROKE = 16;
const R = (RING - STROKE) / 2;
const CIRC = 2 * Math.PI * R;
// Round caps reach STROKE/2 past each end, so leave that plus a small gap.
const GAP = STROKE + 4;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Segmented ring: one rounded arc per phase on a tinted track, drawn in on load. */
function PhaseRing({
  phases,
  total,
  progress,
}: {
  phases: { key: string; value: number; color: string }[];
  total: number;
  progress: SharedValue<number>;
}) {
  const shown = phases.filter((p) => p.value > 0);
  const lead = shown[0]?.color ?? 'rgba(255,255,255,0.2)';
  let start = 0;
  return (
    <Svg width={RING} height={RING} accessible={false}>
      <Circle
        cx={RING / 2}
        cy={RING / 2}
        r={R}
        stroke={withAlpha(lead, 0.18)}
        strokeWidth={STROKE}
        fill="none"
      />
      {total
        ? shown.map((p) => {
            const frac = p.value / total;
            const angle = -90 + start * 360;
            start += frac;
            const len = shown.length === 1 ? CIRC : Math.max(0.1, frac * CIRC - GAP);
            return (
              <RingArc key={p.key} color={p.color} len={len} angle={angle} progress={progress} />
            );
          })
        : null}
    </Svg>
  );
}

function RingArc({
  color,
  len,
  angle,
  progress,
}: {
  color: string;
  len: number;
  angle: number;
  progress: SharedValue<number>;
}) {
  const props = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - progress.value) }));
  return (
    <AnimatedCircle
      cx={RING / 2}
      cy={RING / 2}
      r={R}
      stroke={color}
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeDasharray={[len, CIRC]}
      fill="none"
      rotation={angle}
      originX={RING / 2}
      originY={RING / 2}
      animatedProps={props}
    />
  );
}

function CountBadge({
  t,
  color,
  value,
  loading,
  solid,
}: {
  t: StaffTheme;
  color: string;
  value?: number;
  loading?: boolean;
  solid?: boolean;
}) {
  if (!loading && !value) return null;
  return (
    <View
      className="min-w-[26px] items-center rounded-full px-2 py-0.5"
      style={{ backgroundColor: solid ? color : withAlpha(color, t.isDark ? 0.22 : 0.12) }}
    >
      <Text
        className="font-madefor-semibold text-[12px]"
        style={{ color: solid ? '#FFFFFF' : color, fontVariant: ['tabular-nums'] }}
      >
        {loading ? '…' : fmt(value ?? 0)}
      </Text>
    </View>
  );
}

function QuickTile({
  t,
  item,
  count,
  loading,
  onPress,
}: {
  t: StaffTheme;
  item: ModuleItem;
  count?: number;
  loading: boolean;
  onPress: () => void;
}) {
  const color = hue(t, item.hue);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${count ? `, ${count}` : ''}`}
      className="active:opacity-75"
    >
      <View className="rounded-[20px] p-3.5" style={{ backgroundColor: t.surface, minHeight: 112 }}>
        <View className="flex-row items-start justify-between">
          <View
            className="h-10 w-10 items-center justify-center rounded-[13px]"
            style={{ backgroundColor: withAlpha(color, t.isDark ? 0.22 : 0.12) }}
          >
            <Glyph d={item.glyph} color={color} size={19} />
          </View>
          {item.count ? (
            <Text
              className="font-sora-semibold text-[20px] tracking-[-0.5px]"
              style={{ color: t.text, fontVariant: ['tabular-nums'] }}
            >
              {loading ? '…' : fmt(count ?? 0)}
            </Text>
          ) : (
            <Glyph d={G.chevronRight} color={t.textMuted} size={16} />
          )}
        </View>
        <View className="mt-auto pt-3">
          <Text
            numberOfLines={1}
            className="font-sora-semibold text-[14px]"
            style={{ color: t.text }}
          >
            {item.title}
          </Text>
          <Text
            numberOfLines={1}
            className="mt-0.5 font-madefor text-[12px]"
            style={{ color: t.textMuted }}
          >
            {item.hint}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function WorkflowGroup({
  t,
  item,
  index,
  counts,
  open,
  onToggle,
  onLeaf,
}: {
  t: StaffTheme;
  item: ModuleItem;
  index: number;
  counts: Counts;
  open: boolean;
  onToggle: () => void;
  onLeaf: (leaf: ModuleLeaf) => void;
}) {
  const reduced = useReducedMotion();
  const color = hue(t, item.hue);
  const tint = withAlpha(color, t.isDark ? 0.2 : 0.1);
  const isGroup = !!item.items?.length;
  const expanded = isGroup && open;
  const total = groupTotal(item, counts);
  const rotation = useSharedValue(expanded ? 180 : 0);

  useEffect(() => {
    rotation.value = reduced
      ? expanded
        ? 180
        : 0
      : withTiming(expanded ? 180 : 0, { duration: 220 });
  }, [expanded, reduced, rotation]);

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(360).delay(50 * index)}
      layout={reduced ? undefined : LinearTransition.duration(240)}
      className="overflow-hidden rounded-2xl"
      style={{ backgroundColor: expanded ? tint : 'transparent', marginTop: index ? 4 : 0 }}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={isGroup ? { expanded } : undefined}
        accessibilityLabel={`${item.title}${total ? `, ${total}` : ''}${isGroup ? (expanded ? '. Collapse' : '. Expand') : ''}`}
        className="active:opacity-75"
      >
        <View className="flex-row items-center px-2.5 py-2.5">
          <View
            className="mr-3 h-11 w-11 items-center justify-center rounded-[14px]"
            style={{ backgroundColor: expanded ? t.surface : tint }}
          >
            <Glyph d={item.glyph} color={color} size={20} />
          </View>
          <View className="flex-1 pr-2">
            <Text className="font-sora-semibold text-[15px]" style={{ color: t.text }}>
              {item.title}
            </Text>
            <Text
              numberOfLines={1}
              className="mt-0.5 font-madefor text-[12px]"
              style={{ color: t.textMuted }}
            >
              {item.hint}
              {isGroup ? ` · ${item.items!.length} stages` : ''}
            </Text>
          </View>
          <View className="mr-2" style={{ opacity: expanded ? 0 : 1 }}>
            <CountBadge t={t} color={color} value={total} loading={total === undefined} />
          </View>
          {isGroup ? (
            <Animated.View style={chevronStyle}>
              <Glyph d={G.chevronDown} color={t.textMuted} size={18} />
            </Animated.View>
          ) : (
            <Glyph d={G.chevronRight} color={t.textMuted} size={16} />
          )}
        </View>
      </Pressable>

      {expanded ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(220).delay(60)}
          exiting={reduced ? undefined : FadeOut.duration(120)}
          className="mx-2 mb-2 rounded-xl py-1.5 pr-3"
          style={{ backgroundColor: t.surface }}
        >
          {item.items!.map((leaf, i) => {
            const n = leaf.count?.(counts);
            const last = i === item.items!.length - 1;
            return (
              <Pressable
                key={leaf.title}
                onPress={() => onLeaf(leaf)}
                accessibilityRole="button"
                accessibilityLabel={`${leaf.title}${n ? `, ${n}` : ''}`}
                className="active:opacity-60"
              >
                <View className="flex-row items-center" style={{ minHeight: 44 }}>
                  {/* tree connector: vertical rail + branch into the row */}
                  <View className="h-full w-9 self-stretch">
                    <View
                      className="absolute left-[21px] top-0 w-[2px]"
                      style={{
                        backgroundColor: withAlpha(color, 0.35),
                        bottom: last ? '50%' : 0,
                      }}
                    />
                    <View
                      className="absolute left-[21px] top-1/2 h-[2px] w-3"
                      style={{ backgroundColor: withAlpha(color, 0.35) }}
                    />
                  </View>
                  <View
                    className="mr-2.5 h-2 w-2 rounded-full"
                    style={{ backgroundColor: n ? color : withAlpha(color, 0.3) }}
                  />
                  <Text
                    numberOfLines={1}
                    className="flex-1 font-madefor-medium text-[14px]"
                    style={{ color: n ? t.text : t.textMuted }}
                  >
                    {leaf.title}
                  </Text>
                  {leaf.count ? (
                    <CountBadge
                      t={t}
                      color={color}
                      value={n}
                      loading={n === undefined}
                      solid={!!n}
                    />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

function ModuleDetailSheet({
  sheetRef,
  t,
  selected,
}: {
  sheetRef: React.RefObject<BottomSheetModal | null>;
  t: StaffTheme;
  selected: Selected | null;
}) {
  const color = selected ? hue(t, selected.hue) : t.text;
  return (
    <StaffSheet
      sheetRef={sheetRef}
      t={t}
      title={selected?.title ?? ''}
      subtitle={selected?.group ? `${selected.group} module` : 'CRM module'}
    >
      {selected ? (
        <View className="items-center px-2 pb-2 pt-3">
          <View
            className="h-16 w-16 items-center justify-center rounded-[20px]"
            style={{ backgroundColor: withAlpha(color, t.isDark ? 0.22 : 0.12) }}
          >
            <Glyph d={selected.glyph} color={color} size={28} />
          </View>
          {selected.count !== undefined ? (
            <Text
              className="mt-4 font-sora-semibold text-[34px] tracking-[-1px]"
              style={{ color: t.text, fontVariant: ['tabular-nums'] }}
            >
              {fmt(selected.count)}
            </Text>
          ) : null}
          {selected.count !== undefined ? (
            <Text className="font-madefor text-[13px]" style={{ color: t.textMuted }}>
              {selected.count === 1 ? 'lead' : 'leads'} right now
            </Text>
          ) : null}
          <View className="mt-5 w-full rounded-2xl p-4" style={{ backgroundColor: t.muted }}>
            <Text className="font-sora-semibold text-[14px]" style={{ color: t.text }}>
              Coming to the app soon
            </Text>
            <Text
              className="mt-1 font-madefor text-[13px] leading-[19px]"
              style={{ color: t.textMuted }}
            >
              This screen is being built for mobile. Meanwhile, open {selected.title} in the CRM on
              the web to work on it.
            </Text>
          </View>
        </View>
      ) : null}
    </StaffSheet>
  );
}
