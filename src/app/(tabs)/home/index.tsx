import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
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
import { DashboardSheets, type SheetKey } from '@/components/dashboard-sheets';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { BrandMark, cardShadow, Chip, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { useComplaintProjects, useComplaints } from '@/lib/complaints';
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
  useClientProjects,
  useProjectTracker,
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
  const auth = useAppSelector((state) => state.auth);
  const { palette } = useTheme();
  const padding = useTabScreenPadding();
  const [sheet, setSheet] = useState<SheetKey | null>(null);
  const [selectedId, setSelectedId] = useState<number | undefined>();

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
    : (projects.data ?? []).map((p) => ({
        id: p.id,
        lead_code: p.lead_code,
        name: projectTitle(p, 'Your project'),
      }));
  // Fall back to the first booking if the selected one is no longer listed.
  const activeId = bookings.some((b) => b.id === selectedId) ? selectedId : bookings[0]?.id;

  const dashboard = useProjectDashboard(activeId, live);
  const tracker = useProjectTracker(activeId);
  const data: DashboardData | undefined = IS_DEMO
    ? mockDashboard(scenario, activeId)
    : dashboard.data;

  const name =
    (isClient ? auth.client?.name : isArchitect ? auth.architect?.name : auth.user?.user_name) ||
    'there';
  const displayName = IS_DEMO ? DEMO_CLIENT_NAME : name;

  if (isArchitect && !IS_DEMO) {
    return (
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
    );
  }

  const openTracker = () =>
    activeId === undefined
      ? router.navigate('/project')
      : router.navigate({ pathname: '/project/[leadId]', params: { leadId: String(activeId) } });
  const openPayments = () =>
    router.push({
      pathname: '/home/payments',
      params: { projectId: String(activeId), ...(IS_DEMO ? { scenario } : {}) },
    });

  const refreshing = projects.isRefetching || dashboard.isRefetching;
  const refresh = () => {
    void projects.refetch();
    void dashboard.refetch();
    void tracker.refetch();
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
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.secondary}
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications, new updates"
              hitSlop={8}
              onPress={() => router.push('/home/notifications' as never)}
              style={{ backgroundColor: palette.surface, borderColor: palette.border }}
              className="h-12 w-12 items-center justify-center rounded-full border active:opacity-70"
            >
              <Icon d={dashIcons.bell} color={palette.primary} size={22} />
              {tracker.data?.needs_usable_handover_confirmation ||
              tracker.data?.current?.key === 'CLIENT_APPROVAL' ||
              tracker.data?.current?.key === 'SITE_READINESS' ||
              (tracker.data?.stages?.find((s) => s.key === 'PRODUCTION')?.status === 'COMPLETED' &&
                tracker.data?.stages?.find((s) => s.key === 'SITE_READINESS')?.status !==
                  'COMPLETED') ||
              tracker.data?.can_give_servicing_feedback ||
              tracker.data?.can_give_handover_feedback ||
              tracker.data?.can_give_usable_handover_feedback ? (
                <View
                  className="absolute right-[11px] top-[10px] h-[10px] w-[10px] rounded-full border-2 border-white"
                  style={{ backgroundColor: '#EF4444' }}
                />
              ) : null}
            </Pressable>
          </View>

          {activeId !== undefined ? (
            <ProjectTabs bookings={bookings} selectedId={activeId} onSelect={setSelectedId} />
          ) : null}

          {data ? (
            <>
              <DashboardHero data={data} onPress={openTracker} />

              {complaintsEnabled ? (
                <View className="mt-4">
                  <ComplaintsHomeCard
                    complaints={complaints}
                    onOpen={() => router.push('/home/complaints')}
                    onRaise={() => router.push('/home/complaints/new')}
                  />
                </View>
              ) : null}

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

              <SectionTitle>Payments</SectionTitle>
              <PaymentsCard
                payments={data.payments}
                stages={tracker.data?.stages}
                onViewAll={openPayments}
              />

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
    </View>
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
  const [selectedStage, setSelectedStage] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<ArchitectSort>('newest');

  const allLeads = projects ?? [];

  const stageCounts = new Map<string, number>();
  for (const lead of allLeads) {
    if (!lead.stage) continue;
    stageCounts.set(lead.stage, (stageCounts.get(lead.stage) ?? 0) + 1);
  }
  const stageFilters = Array.from(stageCounts.entries()).map(([slug, count]) => ({
    slug,
    label: stageLabel(slug) ?? slug,
    count,
  }));

  const q = query.trim().toLowerCase();
  const filteredLeads = allLeads
    .filter((lead) => (selectedStage ? lead.stage === selectedStage : true))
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
          />
        }
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          {/* Greeting + assigned lead count */}
          <View className="mb-5 flex-row items-center justify-between gap-3 px-1">
            <View className="flex-1">
              <Text style={{ color: palette.textMuted }} className="font-madefor text-[15px]">Welcome,</Text>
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
            <View className="flex-row items-center gap-2.5">
              <View
                style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                className="rounded-full border px-3.5 py-2"
              >
                <Text style={{ color: palette.text }} className="font-sora-semibold text-[13px]">
                  {allLeads.length} {allLeads.length === 1 ? 'Lead' : 'Leads'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Notifications, new updates"
                hitSlop={8}
                onPress={() => router.push('/home/notifications' as never)}
                style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                className="h-12 w-12 items-center justify-center rounded-full border active:opacity-70"
              >
                <Icon d={dashIcons.bell} color={palette.primary} size={22} />
                <View
                  className="absolute right-[11px] top-[10px] h-[10px] w-[10px] rounded-full border-2"
                  style={{ backgroundColor: '#EF4444', borderColor: palette.surface }}
                />
              </Pressable>
            </View>
          </View>

          {allLeads.length >= 2 ? (
            <View
              style={{ backgroundColor: palette.surface, borderColor: palette.border }}
              className="mb-3 flex-row items-center gap-2.5 rounded-2xl border px-3.5"
            >
              <Icon d={searchIconPath} color={palette.textMuted} size={18} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search by client, lead code, or site…"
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
                  className="py-2 pl-2 active:opacity-70"
                >
                  <Text className="font-madefor-medium text-[12px] text-secondary">Clear</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {complaintsEnabled ? (
            <View className="mb-4">
              <ComplaintsHomeCard
                complaints={complaints}
                onOpen={() => router.push('/home/complaints')}
                onRaise={() => router.push('/home/complaints/new')}
              />
            </View>
          ) : null}

          {stageFilters.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              className="-mx-5 mb-2"
              contentContainerStyle={{ paddingHorizontal: 20, gap: 8, alignItems: 'center' }}
            >
              {[
                { slug: null as string | null, label: 'All', count: allLeads.length },
                ...stageFilters,
              ].map((f) => {
                const active = selectedStage === f.slug;
                return (
                  <Pressable
                    key={f.slug ?? 'all'}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSelectedStage(f.slug === null ? null : active ? null : f.slug)}
                    style={{
                      backgroundColor: active ? colors.secondary : palette.surface,
                      borderColor: active ? colors.secondary : palette.border,
                      borderWidth: 1,
                      borderRadius: 999,
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                    }}
                    className="active:opacity-75"
                  >
                    <Text
                      numberOfLines={1}
                      style={{ color: active ? '#FFFFFF' : palette.textMuted }}
                      className="font-madefor-medium text-[12px]"
                    >
                      {f.label} ({f.count})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {isPending ? (
            <View className="items-center py-20">
              <ActivityIndicator color={colors.secondary} />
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
                setSelectedStage(null);
              }}
            />
          ) : (
            <View className="gap-3">
              <View className="flex-row items-center justify-between">
                <SectionTitle>Assigned leads</SectionTitle>
                {sortedLeads.length >= 2 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Sort by ${SORT_LABELS[sortBy]}. Tap to change.`}
                    onPress={() => setSortBy((prev) => NEXT_SORT[prev])}
                    style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                    className="mt-5 rounded-full border px-3 py-1.5 active:opacity-75"
                  >
                    <Text style={{ color: palette.textMuted }} className="font-madefor-medium text-[12px]">
                      Sort: {SORT_LABELS[sortBy]}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {sortedLeads.map((lead) => {
                const stage = stageLabel(lead.stage);
                const count = lead.instance_count;
                const progress = stageProgress(lead.stage);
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
                        <View className="self-start rounded-full bg-secondary/10 px-2.5 py-1">
                          <Text className="font-madefor-semibold text-[11px] uppercase tracking-[0.8px] text-secondary">
                            {lead.lead_code}
                          </Text>
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{ color: palette.text }}
                          className="mt-2 font-sora-semibold text-[19px] leading-[24px]"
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
                        size={62}
                        stroke={5.5}
                        track={palette.border}
                      >
                        <Text className="font-sora-semibold text-[13px]" style={{ color: palette.text }}>
                          {progress}%
                        </Text>
                      </ProgressRing>
                    </View>
                    <View
                      style={{ borderTopWidth: 1, borderTopColor: palette.border }}
                      className="mt-3.5 flex-row flex-wrap items-center justify-between gap-2 pt-3"
                    >
                      <View className="flex-row flex-wrap items-center gap-2">
                        {stage ? <Chip label={stage} tone="accent" /> : null}
                        <Chip label={`${count} ${count === 1 ? 'item' : 'items'}`} />
                      </View>
                      <View className="flex-row items-center gap-1">
                        <Text className="font-madefor-semibold text-[12px] text-secondary">
                          View
                        </Text>
                        <Icon d={icons.chevronRight} color={colors.secondary} size={16} />
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          <BrandMark />
        </View>
      </ScrollView>
    </View>
  );
}
