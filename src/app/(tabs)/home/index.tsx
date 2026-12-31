import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRootNavigationState, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  body,
  dashIcons,
  DashboardHero,
  muted,
  PaymentsCard,
  PrepareCard,
  ProgressRing,
  ProjectTabs,
  SectionTitle,
  TeamCard,
  TimelineCard,
} from '@/components/dashboard';
import { ComplaintsHomeCard } from '@/components/complaints';
import { isDashboardUser, StaffDashboard, StaffHomePlaceholder } from '@/components/staff-dashboard';
import { DashboardSheets, type SheetKey } from '@/components/dashboard-sheets';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { PendingProjectActions } from '@/components/project-tracker';
import { BrandMark, cardShadow, Chip, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { useChatUnreadTotal } from '@/lib/chat-api';
import { pendingAction, useComplaintProjects, useComplaints } from '@/lib/complaints';
import { type DashboardData, useProjectDashboard } from '@/lib/dashboard-api';
import {
  type ClientBooking,
  mockBookings,
  mockDashboard,
  type PreviewScenario,
  previewScenarios,
  type ProjectCount,
} from '@/lib/dashboard-mock';
import { DEMO_CLIENT_NAME, IS_DEMO } from '@/lib/demo';
import {
  type ClientProject,
  projectTitle,
  stageLabel,
  stageProgress,
  primaryClientProjects,
  useClientProjects,
  useProjectTracker,
  useProjectUpdates,
} from '@/lib/projects-api';
import { useAppSelector } from '@/store';
import { useTheme } from '@/providers/theme-provider';

// Client Home dashboard. Signed-in clients see their bookings from the CRM;
// the demo build (EXPO_PUBLIC_DEMO_MODE) shows sample data instead.

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning,' : h < 17 ? 'Good afternoon,' : 'Good evening,';
}

export default function HomeScreen() {
  const router = useRouter();
  const rootNavState = useRootNavigationState();
  const auth = useAppSelector((state) => state.auth);
  // CRM staff get their own dashboard (web CRM look, vendor DB theme).
  if (!IS_DEMO && auth.accountType === 'system_user' && auth.user) {
    return isDashboardUser(auth.user) ? (
      <StaffDashboard user={auth.user} />
    ) : (
      <StaffHomePlaceholder user={auth.user} />
    );
  }
  return <ClientHomeScreen />;
}

function ClientHomeScreen() {
  const router = useRouter();
  const rootNavState = useRootNavigationState();
  const auth = useAppSelector((state) => state.auth);
  const { palette, isDark } = useTheme();
  const padding = useTabScreenPadding();
  const [sheet, setSheet] = useState<SheetKey | null>(null);
  const [selectedId, setSelectedId] = useState<number | undefined>();
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const chatUnread = useChatUnreadTotal();

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (sheet) {
          setSheet(null);
          return true;
        }
        setExitModalOpen(true);
        return true;
      });
      return () => sub.remove();
    }, [sheet]),
  );

  // Demo-only preview controls.
  const [scenario, setScenario] = useState<PreviewScenario>('production');
  const [projectCount, setProjectCount] = useState<ProjectCount>(2);

  const isClient = auth.accountType === 'client';
  const isArchitect = auth.accountType === 'architect';
  const canViewProjects = isClient || isArchitect;
  const { complaints } = useComplaints();
  const complaintProjects = useComplaintProjects();
  const complaintsEnabled =
    canViewProjects && (complaintProjects.enabled || complaints.length > 0);
  const live = canViewProjects && !IS_DEMO;
  const projects = useClientProjects();

  const bookings: ClientBooking[] = IS_DEMO
    ? mockBookings(projectCount)
    : primaryClientProjects(projects.data).map((p) => ({
        id: p.id,
        lead_code: p.lead_code,
        name: projectTitle(p, 'Your project'),
      }));
  // Fall back to the first booking if the selected one is no longer listed.
  const activeId = bookings.some((b) => b.id === selectedId) ? selectedId : bookings[0]?.id;

  const dashboard = useProjectDashboard(activeId, live);
  const tracker = useProjectTracker(activeId);
  const updates = useProjectUpdates(activeId);
  const readSet = useMemo(() => new Set(readIds), [readIds]);

  useFocusEffect(
    useCallback(() => {
      if (!activeId) {
        setReadIds([]);
        return;
      }
      AsyncStorage.getItem(`notifications_read:${activeId}`)
        .then((raw) => {
          if (!raw) {
            setReadIds([]);
            return;
          }
          const parsed = JSON.parse(raw);
          setReadIds(Array.isArray(parsed) ? parsed.map(String) : []);
        })
        .catch(() => undefined);
    }, [activeId]),
  );
  const data: DashboardData | undefined = IS_DEMO
    ? mockDashboard(scenario, activeId)
    : dashboard.data;

  const name =
    (isClient ? auth.client?.name : isArchitect ? auth.architect?.name : auth.user?.user_name) ||
    'there';
  const displayName = IS_DEMO ? DEMO_CLIENT_NAME : name;

  // Hooks must run before the architect early return below.
  const [pulling, setPulling] = useState(false);

  if (isArchitect && !IS_DEMO) {
    return (
      <>
        <ArchitectHome
          displayName={displayName}
          projects={projects.data}
          isPending={projects.isPending}
          isError={projects.isError}
          isRefetching={projects.isRefetching}
          onRefresh={() => void projects.refetch()}
          complaintsEnabled={complaintsEnabled}
          complaints={complaints}
        />
        <ExitAppModal
          visible={exitModalOpen}
          onCancel={() => setExitModalOpen(false)}
          onExit={() => {
            setExitModalOpen(false);
            BackHandler.exitApp();
          }}
        />
      </>
    );
  }

  const openTracker = () => {
    if (!rootNavState?.key) return;
    if (activeId === undefined) {
      router.navigate('/project');
    } else {
      router.navigate({
        pathname: '/project/[leadId]',
        params: { leadId: String(activeId), from: 'home' },
      });
    }
  };
  const openCurrentStage = () => {
    if (!rootNavState?.key) return;
    if (activeId === undefined || !data?.current?.key) {
      openTracker();
      return;
    }
    const stageKey = tracker.data?.is_pre_production ? 'PRE_PRODUCTION' : data.current.key;
    const pathname =
      stageKey === 'BOOKING'
        ? '/project/booking/[leadId]'
        : stageKey === 'FINAL_MEASUREMENT'
          ? '/project/final-measurement/[leadId]'
          : stageKey === 'CLIENT_APPROVAL'
            ? '/project/client-approval/[leadId]'
            : stageKey === 'PRE_PRODUCTION'
              ? '/project/pre-production/[leadId]'
              : stageKey === 'PRODUCTION'
                ? '/project/production/[leadId]'
                : stageKey === 'READY_TO_DISPATCH'
                  ? '/project/ready-to-dispatch/[leadId]'
                  : stageKey === 'SITE_READINESS'
                    ? '/project/site-readiness/[leadId]'
                    : stageKey === 'DISPATCH_PLANNING'
                      ? '/project/dispatch-planning/[leadId]'
                      : stageKey === 'DISPATCH'
                        ? '/project/dispatch/[leadId]'
                        : stageKey === 'INSTALLATION'
                          ? '/project/installation/[leadId]'
                          : (stageKey as string) === 'USABLE_HANDOVER'
                            ? '/project/usable-handover/[leadId]'
                            : stageKey === 'HANDOVER'
                              ? '/project/handover/[leadId]'
                              : stageKey === 'SERVICING'
                                ? '/project/servicing/[leadId]'
                                : null;
    if (!pathname) {
      openTracker();
      return;
    }
    router.push({ pathname, params: { leadId: String(activeId) } });
  };
  const openPayments = () => {
    if (!rootNavState?.key) return;
    router.push({
      pathname: '/home/payments',
      params: { projectId: String(activeId), ...(IS_DEMO ? { scenario } : {}) },
    });
  };

  const refresh = () => {
    setPulling(true);
    void Promise.all([
      projects.refetch(),
      dashboard.refetch(),
      tracker.refetch(),
    ]).finally(() => setPulling(false));
  };

  // What to show below the greeting while there is no dashboard yet.
  let placeholder: ReactNode = null;
  if (!data) {
    if (!IS_DEMO && !canViewProjects) {
      placeholder = <Notice text="Your client dashboard will appear here." />;
    } else if (projects.isPending || (activeId !== undefined && dashboard.isPending)) {
      placeholder = (
        <View className="items-center py-20">
          <ActivityIndicator color={colors.secondary} />
        </View>
      );
    } else if (projects.isError || dashboard.isError) {
      placeholder = (
        <Notice
          text="We couldn’t load your project right now."
          actionLabel="Try again"
          onAction={refresh}
        />
      );
    } else if (!bookings.length) {
      placeholder = (
        <Notice
          text={
            isArchitect
              ? 'No leads assigned to you yet.'
              : 'Your project will appear here once your booking is confirmed.'
          }
        />
      );
    }
  }

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <ScrollView
        {...tabScrollProps}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ ...padding, paddingHorizontal: 20, flexGrow: 1 }}
        refreshControl={
          live ? (
            <RefreshControl
              refreshing={pulling}
              onRefresh={refresh}
              tintColor={colors.secondary}
              colors={[colors.secondary]}
              progressBackgroundColor={palette.surface}
            />
          ) : undefined
        }
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          {/* Greeting + notifications */}
          <View className="mb-5 flex-row items-center justify-between gap-3 px-1">
            <View className="flex-1">
              <Text className="font-madefor text-[15px]" style={{ color: palette.textMuted }}>
                Welcome,
              </Text>
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                style={{ color: palette.text }}
                className="mt-0.5 font-sora-semibold text-[28px] leading-[36px] tracking-[-1px]"
              >
                {displayName}
                <Text className="text-secondary">.</Text>
              </Text>
            </View>
            {(() => {
              const hasSiteReadinessAction = Boolean(
                tracker.data?.current?.key === 'SITE_READINESS' &&
                  tracker.data?.site_readiness &&
                  !tracker.data.site_readiness.completed,
              );
              const hasComplaintAction = complaints.some((c) => Boolean(pendingAction(c)));
              const hasClientAction = Boolean(
                tracker.data?.client_docs?.review?.can_decide ||
                  hasSiteReadinessAction ||
                  tracker.data?.needs_usable_handover_confirmation ||
                  tracker.data?.needs_final_handover_confirmation ||
                  tracker.data?.needs_dispatch_planning_details ||
                  hasComplaintAction,
              );
              const unreadStageCount = (updates.data ?? []).filter((u) => !readSet.has(u.id)).length;
              const hasNotification = Boolean(
                hasClientAction ||
                  tracker.data?.can_give_servicing_feedback ||
                  tracker.data?.can_give_handover_feedback ||
                  tracker.data?.can_give_usable_handover_feedback ||
                  chatUnread > 0 ||
                  unreadStageCount > 0,
              );
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Notifications, new updates"
                  hitSlop={8}
                  onPress={() =>
                    router.push({
                      pathname: '/home/notifications',
                      params: activeId !== undefined ? { leadId: String(activeId) } : {},
                    } as never)
                  }
                  style={{
                    backgroundColor: hasClientAction
                      ? isDark
                        ? 'rgba(226,88,39,0.22)'
                        : '#FFF3ED'
                      : palette.surface,
                    borderColor: hasClientAction ? colors.secondary : palette.border,
                    borderWidth: hasClientAction ? 1.5 : 1,
                  }}
                  className="h-12 w-12 items-center justify-center rounded-full active:opacity-70"
                >
                  <Icon
                    d={dashIcons.bell}
                    color={hasClientAction ? colors.secondary : palette.primary}
                    size={22}
                  />
                  {hasNotification ? (
                    <View
                      className="absolute right-[9px] top-[9px] h-[11px] w-[11px] rounded-full border-2 border-white"
                      style={{ backgroundColor: hasClientAction ? colors.secondary : '#EF4444' }}
                    />
                  ) : null}
                </Pressable>
              );
            })()}
          </View>

          {activeId !== undefined ? (
            <ProjectTabs bookings={bookings} selectedId={activeId} onSelect={setSelectedId} />
          ) : null}

          {data ? (
            <>
              <DashboardHero
                data={data}
                servicing={tracker.data?.servicing}
                onPress={openCurrentStage}
              />

              <PendingProjectActions
                data={tracker.data}
                onOpenDesignReview={
                  activeId !== undefined
                    ? () =>
                        router.push({
                          pathname: '/project/client-approval/[leadId]',
                          params: { leadId: String(activeId) },
                        })
                    : undefined
                }
                onOpenSiteReadiness={
                  activeId !== undefined
                    ? () =>
                        router.push({
                          pathname: '/project/site-readiness/[leadId]',
                          params: { leadId: String(activeId) },
                        })
                    : undefined
                }
                onOpenDispatchPlanning={
                  activeId !== undefined
                    ? () =>
                        router.push({
                          pathname: '/project/dispatch-planning/[leadId]',
                          params: { leadId: String(activeId) },
                        })
                    : undefined
                }
              />

              {data.current ? (
                <>
                  <SectionTitle>Project timeline</SectionTitle>
                  <TimelineCard
                    current={data.current}
                    next={data.next}
                    onOpenTracker={openTracker}
                  />
                </>
              ) : (
                <Pressable
                  onPress={openTracker}
                  accessibilityRole="button"
                  style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                  className="mt-4 items-center rounded-full border py-3.5 active:opacity-70"
                >
                  <Text style={{ color: palette.text }} className="font-sora-medium text-[14px]">
                    View your project journey
                  </Text>
                </Pressable>
              )}

              {data.prepare ? (
                <View className="mt-4">
                  <PrepareCard prepare={data.prepare} />
                </View>
              ) : null}

              {data.payments.booking_value > 0 ||
              data.payments.paid > 0 ||
              data.payments.receipts.length > 0 ? (
                <>
                  <SectionTitle>Payments</SectionTitle>
                  <PaymentsCard
                    payments={data.payments}
                    stages={tracker.data?.stages}
                    onViewAll={openPayments}
                  />
                </>
              ) : null}

              {data.team.length ? (
                <>
                  <SectionTitle
                    action={
                      <Pressable
                        onPress={() => setSheet('team')}
                        hitSlop={8}
                        accessibilityRole="button"
                      >
                        <Text className="font-madefor-medium text-[13px] text-secondary">
                          View all
                        </Text>
                      </Pressable>
                    }
                  >
                    My team
                  </SectionTitle>
                  <TeamCard team={data.team} />
                </>
              ) : null}

              {complaintsEnabled ? (
                <View className="mt-5">
                  <ComplaintsHomeCard
                    complaints={complaints}
                    onOpen={() => router.push('/home/complaints')}
                    onRaise={() => router.push('/home/complaints/new')}
                  />
                </View>
              ) : null}
            </>
          ) : (
            placeholder
          )}

          {IS_DEMO ? (
            <PreviewSwitcher
              value={scenario}
              onChange={setScenario}
              projectCount={projectCount}
              onProjectCount={setProjectCount}
            />
          ) : null}

          <BrandMark />
        </View>
      </ScrollView>

      {data ? <DashboardSheets open={sheet} onChange={setSheet} data={data} /> : null}

      <ExitAppModal
        visible={exitModalOpen}
        onCancel={() => setExitModalOpen(false)}
        onExit={() => {
          setExitModalOpen(false);
          BackHandler.exitApp();
        }}
      />
    </View>
  );
}

function ExitAppModal({
  visible,
  onCancel,
  onExit,
}: {
  visible: boolean;
  onCancel: () => void;
  onExit: () => void;
}) {
  const { palette, isDark } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable
        onPress={onCancel}
        className="flex-1 items-center justify-center bg-black/50 px-6"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-[330px] rounded-[24px] p-6"
          style={{
            backgroundColor: palette.surface,
            borderWidth: 1,
            borderColor: palette.border,
          }}
        >
          <View
            className="h-12 w-12 items-center justify-center self-center rounded-full"
            style={{ backgroundColor: isDark ? 'rgba(226,88,39,0.18)' : '#FFF1EB' }}
          >
            <Icon
              d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
              color={colors.secondary}
              size={20}
            />
          </View>
          <Text
            style={{ color: palette.text }}
            className="mt-4 text-center font-sora-semibold text-[18px]"
          >
            Exit app?
          </Text>
          <Text
            style={{ color: palette.textMuted }}
            className="mt-1.5 text-center font-madefor text-[13.5px] leading-[19px]"
          >
            Are you sure you want to close Shambhala Setu?
          </Text>
          <View className="mt-5 flex-row gap-2.5">
            <Pressable
              onPress={onCancel}
              className="flex-1 items-center rounded-[12px] py-3 active:opacity-80"
              style={{
                backgroundColor: palette.surfaceMuted,
                borderWidth: 1,
                borderColor: palette.border,
              }}
            >
              <Text style={{ color: palette.text }} className="font-madefor-semibold text-[14px]">
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={onExit}
              className="flex-1 items-center rounded-[12px] bg-secondary py-3 active:opacity-85"
            >
              <Text className="font-madefor-semibold text-[14px] text-white">Exit</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Notice({
  text,
  actionLabel,
  onAction,
}: {
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { palette } = useTheme();
  return (
    <View className="items-center px-6 py-16">
      <Text className="text-center font-madefor text-[15px] leading-[22px]" style={{ color: palette.textMuted }}>
        {text}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={{ borderColor: palette.border, backgroundColor: palette.surface }}
          className="mt-4 min-h-11 justify-center rounded-full border px-5 active:opacity-70"
        >
          <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px]">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Demo build only: flip between sample states while presenting the design. */
function PreviewSwitcher({
  value,
  onChange,
  projectCount,
  onProjectCount,
}: {
  value: PreviewScenario;
  onChange: (s: PreviewScenario) => void;
  projectCount: ProjectCount;
  onProjectCount: (n: ProjectCount) => void;
}) {
  return (
    <View className="mt-8 rounded-[20px] border border-dashed border-primary/20 p-3.5">
      <Text
        className="mb-2.5 px-1 font-madefor-medium text-[11px] uppercase tracking-[1px]"
        style={{ color: muted }}
      >
        UI preview · sample data
      </Text>
      <Segments
        options={previewScenarios.map((s) => ({ key: s.key, label: s.label }))}
        value={value}
        onChange={onChange}
      />
      <View className="mt-2">
        <Segments
          options={[
            { key: 1 as const, label: '1 project' },
            { key: 2 as const, label: '2' },
            { key: 3 as const, label: '3' },
            { key: 4 as const, label: '4' },
          ]}
          value={projectCount}
          onChange={onProjectCount}
        />
      </View>
    </View>
  );
}

function Segments<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View className="flex-row gap-1.5 rounded-full bg-primary/5 p-1">
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={String(o.key)}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            className={`flex-1 items-center rounded-full py-2 ${active ? 'bg-primary' : ''}`}
          >
            <Text
              className={`font-madefor-medium text-[12px] ${active ? 'text-white' : 'text-primary/70'}`}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const searchIconPath = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.35-4.35';
const pinIconPath =
  'M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Zm0-8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z';
const rulerIconPath =
  'M14.5 3.5 20.5 9.5 9.5 20.5 3.5 14.5 14.5 3.5zM12 6l2 2M9.5 8.5l2 2M7 11l2 2';

const ARCHITECT_STAGE_BUCKETS = [
  {
    key: 'design',
    label: 'Design & approval',
    color: '#D8CBC3',
    stages: new Set([
      'open-lead',
      'initial-site-measurement-stage',
      'designing-stage',
      'booking-stage',
      'final-site-measurement-stage',
      'client-documentation-stage',
      'client-approval-stage',
    ]),
  },
  {
    key: 'production',
    label: 'Production',
    color: colors.secondary,
    stages: new Set(['tech-check-stage', 'order-login-stage', 'production-stage']),
  },
  {
    key: 'dispatch',
    label: 'Dispatch & site',
    color: '#8A6B5E',
    stages: new Set([
      'ready-to-dispatch-stage',
      'site-readiness-stage',
      'dispatch-planning-stage',
      'dispatch-stage',
    ]),
  },
  {
    key: 'installation',
    label: 'Installation',
    color: colors.primary,
    stages: new Set(['under-installation-stage']),
  },
  {
    key: 'handed_over',
    label: 'Handed over',
    color: '#1F7A4D',
    stages: new Set(['final-handover-stage', 'servicing-stage', 'project-completed']),
  },
] as const;

function bucketForStage(stage: string | null) {
  if (!stage) return 'design';
  const match = ARCHITECT_STAGE_BUCKETS.find((b) => b.stages.has(stage));
  return match?.key ?? 'design';
}

type ArchitectSort = 'newest' | 'name' | 'stage';

const SORT_LABELS: Record<ArchitectSort, string> = {
  newest: 'Newest',
  name: 'Name A–Z',
  stage: 'Stage',
};

const NEXT_SORT: Record<ArchitectSort, ArchitectSort> = {
  newest: 'name',
  name: 'stage',
  stage: 'newest',
};

function ArchitectHome({
  displayName,
  projects,
  isPending,
  isError,
  isRefetching,
  onRefresh,
  complaintsEnabled,
  complaints,
}: {
  displayName: string;
  projects: ClientProject[] | undefined;
  isPending: boolean;
  isError: boolean;
  isRefetching: boolean;
  onRefresh: () => void;
  complaintsEnabled: boolean;
  complaints: ReturnType<typeof useComplaints>['complaints'];
}) {
  const padding = useTabScreenPadding();
  const { palette } = useTheme();
  const [query, setQuery] = useState('');
  const [selectedBucket, setSelectedBucket] = useState<string | null>(null);
  const router = useRouter();
  const [sortBy, setSortBy] = useState<ArchitectSort>('newest');

  const allLeads = projects ?? [];

  const q = query.trim().toLowerCase();
  const filteredLeads = allLeads
    .filter((lead) => (selectedBucket ? bucketForStage(lead.stage) === selectedBucket : true))
    .filter((lead) =>
      q
        ? [lead.name, lead.lead_code, lead.site_address ?? '', projectTitle(lead, '')]
            .join(' ')
            .toLowerCase()
            .includes(q)
        : true,
    );

  const sortedLeads = [...filteredLeads].sort((a, b) => {
    if (sortBy === 'name') {
      return (a.name || projectTitle(a)).localeCompare(b.name || projectTitle(b));
    }
    if (sortBy === 'stage') {
      return (stageLabel(a.stage) ?? '').localeCompare(stageLabel(b.stage) ?? '');
    }
    return 0;
  });

  const activeBucketMeta = selectedBucket
    ? ARCHITECT_STAGE_BUCKETS.find((b) => b.key === selectedBucket)
    : undefined;

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <ScrollView
        {...tabScrollProps}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ ...padding, paddingHorizontal: 20, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={onRefresh}
            tintColor={colors.secondary}
            colors={[colors.secondary]}
            progressBackgroundColor={palette.surface}
          />
        }
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          {/* Architect header */}
          <View className="mb-5 flex-row items-start justify-between gap-3 px-1">
            <View className="flex-1">
              <View
                style={{ backgroundColor: palette.chipBg }}
                className="mb-2.5 flex-row items-center gap-1.5 self-start rounded-full px-3 py-1"
              >
                <Icon d={rulerIconPath} color={palette.primary} size={13} />
                <Text className="font-madefor-medium text-[12px]" style={{ color: palette.text }}>
                  Architect partner
                </Text>
              </View>
              <Text className="font-madefor text-[15px]" style={{ color: palette.textMuted }}>
                Welcome,
              </Text>
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                style={{ color: palette.text }}
                className="mt-0.5 font-sora-semibold text-[28px] leading-[36px] tracking-[-1px]"
              >
                {displayName}
                <Text className="text-secondary">.</Text>
              </Text>
              <Text className="mt-1 font-madefor text-[14px]" style={{ color: palette.textMuted }}>
                {"Here's how your clients' homes are coming along."}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications, new updates"
              hitSlop={8}
              onPress={() => router.push('/home/notifications' as never)}
              style={{ backgroundColor: palette.surface, borderColor: palette.border }}
              className="mt-1 h-11 w-11 items-center justify-center rounded-full border active:opacity-70"
            >
              <Icon d={dashIcons.bell} color={palette.primary} size={20} />
              <View
                className="absolute right-[10px] top-[9px] h-[9px] w-[9px] rounded-full border-2"
                style={{ backgroundColor: '#EF4444', borderColor: palette.surface }}
              />
            </Pressable>
          </View>

          {allLeads.length > 0 ? (
            <View
              style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
              className="mb-4 rounded-[24px] border p-4"
            >
              <View className="flex-row items-center justify-between gap-2">
                <Text className="font-sora-semibold text-[16px]" style={{ color: palette.text }}>
                  Projects by stage
                </Text>
                <Text className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                  {`${allLeads.length} total`}
                </Text>
              </View>

              {(() => {
                const counts = new Map<string, number>();
                for (const lead of allLeads) {
                  const k = bucketForStage(lead.stage);
                  counts.set(k, (counts.get(k) ?? 0) + 1);
                }
                const items = ARCHITECT_STAGE_BUCKETS.map((b) => ({
                  ...b,
                  count: counts.get(b.key) ?? 0,
                }));
                const nonZero = items.filter((b) => b.count > 0);
                return (
                  <>
                    <View className="mt-3.5 h-3 flex-row gap-1">
                      {nonZero.map((b) => {
                        const active = selectedBucket === b.key;
                        const dimmed = selectedBucket !== null && !active;
                        return (
                          <Pressable
                            key={b.key}
                            accessibilityRole="button"
                            accessibilityLabel={`Filter by ${b.label}`}
                            onPress={() =>
                              setSelectedBucket((prev) => (prev === b.key ? null : b.key))
                            }
                            className="h-full rounded-full"
                            style={{
                              flex: b.count,
                              backgroundColor: b.color,
                              opacity: dimmed ? 0.3 : 1,
                            }}
                          />
                        );
                      })}
                    </View>

                    <View className="mt-4 flex-row flex-wrap">
                      {items.map((b, idx) => {
                        const active = selectedBucket === b.key;
                        const empty = b.count === 0;
                        return (
                          <Pressable
                            key={b.key}
                            disabled={empty}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() =>
                              setSelectedBucket((prev) => (prev === b.key ? null : b.key))
                            }
                            className={`w-1/2 py-1 ${idx % 2 === 0 ? 'pr-1.5' : 'pl-1.5'} ${
                              empty ? 'opacity-45' : 'active:opacity-75'
                            }`}
                          >
                            <View
                              className="flex-row items-center justify-between gap-2 rounded-xl px-2.5 py-1.5"
                              style={{
                                backgroundColor: active ? palette.surfaceMuted : 'transparent',
                                borderWidth: 1,
                                borderColor: active ? palette.border : 'transparent',
                              }}
                            >
                              <View className="min-w-0 flex-1 flex-row items-center gap-2">
                                <View
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: b.color }}
                                />
                                <Text
                                  numberOfLines={1}
                                  style={{ color: active ? palette.text : palette.textMuted }}
                                  className={`flex-1 text-[12px] ${
                                    active ? 'font-madefor-semibold' : 'font-madefor'
                                  }`}
                                >
                                  {b.label}
                                </Text>
                              </View>
                              <Text
                                className="shrink-0 font-sora-semibold text-[13px]"
                                style={{ color: palette.text }}
                              >
                                {b.count}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                );
              })()}
            </View>
          ) : null}

          {!isPending && !isError && allLeads.length > 0 ? (
            <SectionTitle
              action={
                activeBucketMeta ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setSelectedBucket(null)}
                    hitSlop={8}
                    className="active:opacity-70"
                  >
                    <Text className="font-madefor-medium text-[13px] text-secondary">
                      Show all
                    </Text>
                  </Pressable>
                ) : undefined
              }
            >
              {activeBucketMeta
                ? `${activeBucketMeta.label} (${sortedLeads.length})`
                : 'Assigned leads'}
            </SectionTitle>
          ) : null}

          {allLeads.length >= 2 ? (
            <View className="mb-3 flex-row items-center gap-2">
              <View
                style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                className="flex-1 flex-row items-center gap-2 rounded-2xl border px-3.5"
              >
                <Icon d={searchIconPath} color={palette.textMuted} size={18} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search client, code, site…"
                  placeholderTextColor={palette.textMuted}
                  style={{ color: palette.text }}
                  className="min-h-11 flex-1 font-madefor text-[14px]"
                  returnKeyType="search"
                />
                {query ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setQuery('')}
                    className="py-2 pl-1 active:opacity-70"
                  >
                    <Text className="font-madefor-medium text-[12px] text-secondary">Clear</Text>
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Sort by ${SORT_LABELS[sortBy]}. Tap to change.`}
                onPress={() => setSortBy((prev) => NEXT_SORT[prev])}
                style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                className="min-h-11 justify-center rounded-2xl border px-3.5 active:opacity-75"
              >
                <Text className="font-madefor-medium text-[12px]" style={{ color: palette.text }}>
                  {SORT_LABELS[sortBy]}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {isPending ? (
            <View className="mt-2 gap-3">
              {[0, 1, 2].map((i) => (
                <View
                  key={i}
                  style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
                  className="rounded-[24px] border p-4"
                >
                  <View className="flex-row items-center justify-between gap-4">
                    <View className="flex-1 gap-2.5">
                      <View style={{ backgroundColor: palette.surfaceMuted }} className="h-5 w-24 rounded-full" />
                      <View style={{ backgroundColor: palette.surfaceMuted }} className="h-6 w-44 rounded-lg" />
                      <View style={{ backgroundColor: palette.surfaceMuted }} className="h-4 w-32 rounded-lg" />
                    </View>
                    <View style={{ backgroundColor: palette.surfaceMuted }} className="h-[62px] w-[62px] rounded-full" />
                  </View>
                  <View style={{ borderTopWidth: 1, borderTopColor: palette.border }} className="mt-4 flex-row gap-2 pt-3">
                    <View style={{ backgroundColor: palette.surfaceMuted }} className="h-6 w-24 rounded-full" />
                    <View style={{ backgroundColor: palette.surfaceMuted }} className="h-6 w-16 rounded-full" />
                  </View>
                </View>
              ))}
            </View>
          ) : isError ? (
            <Notice
              text="We couldn’t load your assigned leads right now."
              actionLabel="Try again"
              onAction={onRefresh}
            />
          ) : !allLeads.length ? (
            <Notice text="No leads assigned to you yet." />
          ) : !sortedLeads.length ? (
            <Notice
              text={
                query.trim()
                  ? `No leads matching “${query.trim()}”.`
                  : 'No leads in this stage.'
              }
              actionLabel="Reset filters"
              onAction={() => {
                setQuery('');
                setSelectedBucket(null);
              }}
            />
          ) : (
            <View className="gap-3">
              {sortedLeads.map((lead) => {
                const stage = stageLabel(lead.stage);
                const count = lead.instance_count;
                const progress = stageProgress(lead.stage);
                const bucketKey = bucketForStage(lead.stage);
                const bucketColor =
                  ARCHITECT_STAGE_BUCKETS.find((b) => b.key === bucketKey)?.color ?? colors.secondary;
                return (
                  <Pressable
                    key={lead.id}
                    accessibilityRole="button"
                    accessibilityHint="Opens lead tracker"
                    onPress={() =>
                      router.navigate({
                        pathname: '/project/[leadId]',
                        params: { leadId: String(lead.id), from: 'home' },
                      })
                    }
                    style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
                    className="rounded-[24px] border p-4 active:opacity-80"
                  >
                    <View className="flex-row items-center gap-3.5">
                      <View className="flex-1">
                        <View className="flex-row items-center gap-2">
                          <View
                            style={{ backgroundColor: palette.surfaceMuted }}
                            className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1"
                          >
                            <View
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: bucketColor }}
                            />
                            <Text
                              className="font-madefor-semibold text-[11px] uppercase tracking-[0.8px]"
                              style={{ color: palette.text }}
                            >
                              {lead.lead_code}
                            </Text>
                          </View>
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{ color: palette.text }}
                          className="mt-2 font-sora-semibold text-[18px] leading-[24px]"
                        >
                          {lead.name || projectTitle(lead)}
                        </Text>
                        {lead.name ? (
                          <Text
                            numberOfLines={1}
                            style={{ color: palette.textMuted }}
                            className="mt-0.5 font-madefor-medium text-[13px]"
                          >
                            {projectTitle(lead)}
                          </Text>
                        ) : null}
                        {lead.site_address ? (
                          <View className="mt-2 flex-row items-start gap-1.5">
                            <View className="mt-0.5">
                              <Icon d={pinIconPath} color={palette.textMuted} size={14} />
                            </View>
                            <Text
                              numberOfLines={2}
                              style={{ color: palette.textMuted }}
                              className="flex-1 font-madefor text-[12px] leading-[17px]"
                            >
                              {lead.site_address}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <ProgressRing
                        percent={progress}
                        size={60}
                        stroke={5.5}
                        color={bucketColor}
                        track={palette.border}
                      >
                        <Text className="font-sora-semibold text-[13px]" style={{ color: palette.text }}>
                          {progress}%
                        </Text>
                      </ProgressRing>
                    </View>
                    <View
                      className="mt-3.5 flex-row items-center justify-between gap-2 pt-3"
                      style={{ borderTopWidth: 1, borderTopColor: palette.border }}
                    >
                      <View className="flex-1 flex-row flex-wrap items-center gap-2">
                        {stage ? <Chip label={stage} tone="accent" /> : null}
                        <Chip label={`${count} ${count === 1 ? 'item' : 'items'}`} />
                      </View>
                      <Icon d={icons.chevronRight} color={palette.textMuted} size={18} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {complaintsEnabled ? (
            <View className="mt-5">
              <ComplaintsHomeCard
                complaints={complaints}
                onOpen={() => router.push('/home/complaints')}
                onRaise={() => router.push('/home/complaints/new')}
              />
            </View>
          ) : null}

          <BrandMark />
        </View>
      </ScrollView>
    </View>
  );
}
