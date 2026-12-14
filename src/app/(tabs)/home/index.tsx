import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import {
  body,
  dashIcons,
  DashboardHero,
  muted,
  PaymentsCard,
  PrepareCard,
  ProjectTabs,
  SectionTitle,
  TeamCard,
  TimelineCard,
} from '@/components/dashboard';
import { ComplaintsHomeCard } from '@/components/complaints';
import { DashboardSheets, type SheetKey } from '@/components/dashboard-sheets';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { BrandMark, Icon } from '@/components/project-ui';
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
import { projectTitle, useClientProjects, useProjectTracker } from '@/lib/projects-api';
import { useAppSelector } from '@/store';

// Client Home dashboard. Signed-in clients see their bookings from the CRM;
// the demo build (EXPO_PUBLIC_DEMO_MODE) shows sample data instead.

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning,' : h < 17 ? 'Good afternoon,' : 'Good evening,';
}

export default function HomeScreen() {
  const auth = useAppSelector((state) => state.auth);
  const padding = useTabScreenPadding();
  const [sheet, setSheet] = useState<SheetKey | null>(null);
  const [selectedId, setSelectedId] = useState<number | undefined>();

  // Demo-only preview controls.
  const [scenario, setScenario] = useState<PreviewScenario>('production');
  const [projectCount, setProjectCount] = useState<ProjectCount>(2);

  const isClient = auth.accountType === 'client';
  const { complaints } = useComplaints();
  const complaintsEnabled = useComplaintProjects().enabled || complaints.length > 0;
  const live = isClient && !IS_DEMO;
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

  const name = (isClient ? auth.client?.name : auth.user?.user_name) || 'there';
  const displayName = IS_DEMO ? DEMO_CLIENT_NAME : name;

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
    if (!IS_DEMO && !isClient) {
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
      placeholder = <Notice text="Your project will appear here once your booking is confirmed." />;
    }
  }

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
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
              <Text className="font-madefor text-[15px] text-primary/70">{greeting()}</Text>
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                className="mt-0.5 font-sora-semibold text-[28px] leading-[36px] tracking-[-1px] text-primary"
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
              className="h-12 w-12 items-center justify-center rounded-full border border-primary/10 bg-white active:opacity-70"
            >
              <Icon d={dashIcons.bell} color={colors.primary} size={22} />
              {tracker.data?.can_give_servicing_feedback ||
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
              <DashboardHero data={data} />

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
                  className="mt-4 items-center rounded-full border border-primary/15 bg-white py-3.5 active:opacity-70"
                >
                  <Text className="font-sora-medium text-[14px] text-primary">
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
  return (
    <View className="items-center px-6 py-16">
      <Text className="text-center font-madefor text-[15px] leading-[22px]" style={{ color: body }}>
        {text}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          className="mt-4 min-h-11 justify-center rounded-full border border-primary/20 px-5 active:opacity-70"
        >
          <Text className="font-madefor-medium text-[14px] text-primary">{actionLabel}</Text>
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
