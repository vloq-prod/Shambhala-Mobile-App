import { format, parseISO } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import { DashboardHero } from '@/components/dashboard';
import { useProjectDashboard } from '@/lib/dashboard-api';
import { Alert, Linking, Modal, Pressable, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { UniversalDocumentViewer } from '@/components/file-viewer/UniversalDocumentViewer';
import { UniversalImageViewer } from '@/components/file-viewer/UniversalImageViewer';
import {
  ChangeRequestCard,
  reviewHeadline,
  ReviewTag,
  type ReviewTagTone,
} from '@/components/design-review';
import { BrandMark, cardShadow, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import { validateIndianMobile } from '@/lib/phone-validation';
import {
  type BookingConfirmation,
  type ClientApprovalSummary,
  type ClientDocsSummary,
  type DesignSelectionGroup,
  type FinalHandoverSummary,
  type InstanceDesignSelections,
  type CurrentStage,
  type DispatchPlanningSummary,
  type DispatchSummary,
  type FinalMeasurementSummary,
  type InstallationSummary,
  type ProductionSummary,
  type ClientProject,
  type ProjectTrackerData,
  type ServicingFeedback,
  type SiteReadinessSummary,
  type StageStatus,
  type TrackerDocument,
  type TrackerFile,
  type TrackerStage,
  type TrackerUpdate,
  isSmallOrderProject,
  stageLabel,
  useClientProjects,
  useConfirmFinalHandover,
  useProjectTracker,
  useConfirmUsableHandover,
  useSaveSiteReadiness,
  useSubmitDispatchPlanning,
  useSubmitHandoverFeedback,
  useSubmitServicingFeedback,
  useSubmitUsableHandoverFeedback,
} from '@/lib/projects-api';

// Client Project Tracker: overview, current stage, the full journey and the
// latest published update. Read-only for the client.

const muted = '#7A6862';
const body = '#6B5A54';
const canvas = '#F7F4F1';

export const statusMeta: Record<
  StageStatus,
  { label: string; fg: string; bg: string; dot: string }
> = {
  PENDING: { label: 'Pending', fg: '#57534E', bg: '#F1EFEC', dot: '#A8A29E' },
  IN_PROGRESS: { label: 'In progress', fg: '#1D4ED8', bg: '#DBEAFE', dot: '#2563EB' },
  ON_HOLD: { label: 'On hold', fg: '#92400E', bg: '#FEF3C7', dot: '#F59E0B' },
  DELAYED: { label: 'Delayed', fg: '#991B1B', bg: '#FEE2E2', dot: '#EF4444' },
  COMPLETED: { label: 'Completed', fg: '#15803D', bg: '#DCFCE7', dot: '#16A34A' },
};

const trackerIcons = {
  check: 'M20 6 9 17l-5-5',
  external: 'M7 17 17 7M8 7h9v9',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  pause: 'M10 5v14M14 5v14',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  lock: 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3',
  play: 'M8 5v14l11-7z',
  image: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5',
  box: 'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16ZM3.3 7l8.7 5 8.7-5M12 22V12',
} as const;

/** "2026-12-24" or an ISO timestamp -> "24 Dec 2026". */
export const formatDay = (value: string | null | undefined) =>
  value ? format(parseISO(value), 'd MMM yyyy') : null;
/** "2026-12-24" or an ISO timestamp -> "December 2026". */
export const formatMonthYear = (value: string | null | undefined) =>
  value ? format(parseISO(value), 'MMMM yyyy') : null;
export const formatDateTime = (value: string) => format(parseISO(value), 'd MMM yyyy · h:mm a');

export const openLink = (url: string) => {
  WebBrowser.openBrowserAsync(url, { toolbarColor: colors.background }).catch(() => {
    // Nothing to recover; the control stays tappable.
  });
};

export const darkStatusMeta: Record<
  StageStatus,
  { label: string; fg: string; bg: string; dot: string }
> = {
  PENDING: { label: 'Pending', fg: '#D6D3D1', bg: 'rgba(168,162,158,0.16)', dot: '#A8A29E' },
  IN_PROGRESS: { label: 'In progress', fg: '#93C5FD', bg: 'rgba(59,130,246,0.20)', dot: '#60A5FA' },
  ON_HOLD: { label: 'On hold', fg: '#FCD34D', bg: 'rgba(245,158,11,0.20)', dot: '#FBBF24' },
  DELAYED: { label: 'Delayed', fg: '#FCA5A5', bg: 'rgba(239,68,68,0.20)', dot: '#F87171' },
  COMPLETED: { label: 'Completed', fg: '#86EFAC', bg: 'rgba(34,197,94,0.20)', dot: '#4ADE80' },
};

export function StatusChip({ status, onDark = false }: { status: StageStatus; onDark?: boolean }) {
  const { isDark } = useTheme();
  const meta = isDark && !onDark ? darkStatusMeta[status] : statusMeta[status];
  return (
    <View
      className="flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1"
      style={{ backgroundColor: meta.bg }}
      accessibilityLabel={`Status: ${meta.label}`}
    >
      {onDark ? null : (
        <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.dot }} />
      )}
      <Text className="font-madefor-semibold text-[12px]" style={{ color: meta.fg }}>
        {meta.label}
      </Text>
    </View>
  );
}

export function SectionHeading({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      className="mb-3.5 mt-8 px-1 font-madefor-medium text-[12px] uppercase tracking-[1px]"
      style={{ color: palette.textMuted }}
    >
      {children}
    </Text>
  );
}

function Card({ children, className = '' }: PropsWithChildren<{ className?: string }>) {
  const { palette } = useTheme();
  return (
    <View
      style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
      className={`rounded-[24px] border p-5 ${className}`}
    >
      {children}
    </View>
  );
}

function buildJourneyStages(data: ProjectTrackerData): TrackerStage[] {
  const isSmallOrder = /^SO\d*-/i.test(data.project.lead_code);
  if (isSmallOrder) {
    const allowed = new Set(['PRODUCTION', 'DISPATCH_PLANNING', 'DISPATCH', 'INSTALLATION']);
    return data.stages
      .filter((s) => allowed.has(s.key))
      .flatMap((s) =>
        s.key === 'PRODUCTION'
          ? [
              {
                key: 'PRE_PRODUCTION' as TrackerStage['key'],
                name: 'Order Login',
                status: data.is_pre_production
                  ? ('IN_PROGRESS' as const)
                  : s.status === 'COMPLETED' || s.status === 'IN_PROGRESS'
                    ? ('COMPLETED' as const)
                    : ('PENDING' as const),
                started_at: s.started_at,
                completed_at: data.is_pre_production ? null : s.started_at,
                original_expected_date: null,
                latest_expected_date: null,
                hold: null,
                sub_stage_count: 0,
                revised: false,
                items: [],
              },
              data.is_pre_production
                ? {
                    ...s,
                    status: 'PENDING' as const,
                    started_at: null,
                    completed_at: null,
                  }
                : s,
            ]
          : s.key === 'INSTALLATION'
            ? [{ ...s, name: 'Under installation' }]
            : [s],
      );
  }

  return data.stages
    .filter((s) => s.key !== 'SERVICING')
    .flatMap((s) =>
      s.key === 'PRODUCTION'
        ? [
            {
              key: 'PRE_PRODUCTION' as TrackerStage['key'],
              name: 'Pre-Production',
              status: data.is_pre_production
                ? ('IN_PROGRESS' as const)
                : s.status === 'COMPLETED' || s.status === 'IN_PROGRESS'
                  ? ('COMPLETED' as const)
                  : ('PENDING' as const),
              started_at: s.started_at,
              completed_at: data.is_pre_production ? null : s.started_at,
              original_expected_date: null,
              latest_expected_date: null,
              hold: null,
              sub_stage_count: 0,
              revised: false,
              items: [],
            },
            data.is_pre_production
              ? {
                  ...s,
                  status: 'PENDING' as const,
                  started_at: null,
                  completed_at: null,
                }
              : s,
          ]
        : s.key === 'HANDOVER'
          ? [
              {
                key: 'USABLE_HANDOVER',
                name: 'Usable Handover',
                status: data.usable_handover
                  ? data.usable_handover.completed
                    ? 'COMPLETED'
                    : 'IN_PROGRESS'
                  : 'UPCOMING',
                started_at: data.usable_handover?.completed_at ?? null,
                completed_at: data.usable_handover?.completed_at ?? null,
                original_expected_date: null,
                latest_expected_date: null,
                hold: null,
                sub_stage_count: 0,
                revised: false,
                items: [],
              } as unknown as TrackerStage,
              s,
            ]
          : [s],
    );
}

function SmallOrderHeroCard({ smallOrder }: { smallOrder: ClientProject }) {
  const { palette } = useTheme();
  const dash = useProjectDashboard(smallOrder.id, true);
  const tracker = useProjectTracker(smallOrder.id);
  const openDetails = () =>
    router.push({
      pathname: '/project/[leadId]',
      params: { leadId: String(smallOrder.id) },
    });

  const smallOrderStages = tracker.data ? buildJourneyStages(tracker.data) : [];
  const percentOverride = tracker.data
    ? Math.min(
        100,
        smallOrderStages.filter((s) => s.status === 'COMPLETED').length * 20,
      )
    : undefined;
  const activeStage =
    smallOrderStages.find((s) => s.status === 'IN_PROGRESS') ??
    [...smallOrderStages].reverse().find((s) => s.status === 'COMPLETED') ??
    smallOrderStages[0];

  if (dash.data) {
    return (
      <DashboardHero
        data={dash.data}
        compact
        percentOverride={percentOverride}
        stageNameOverride={activeStage?.name}
        onPress={openDetails}
      />
    );
  }

  return (
    <Card>
      <Pressable
        onPress={openDetails}
        className="flex-row items-center justify-between gap-3 px-[18px] py-3.5"
      >
        <View className="flex-1 min-w-0">
          <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]" numberOfLines={1}>
            {smallOrder.lead_code}
          </Text>
          <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[12px]" numberOfLines={1}>
            {stageLabel(smallOrder.stage)}
          </Text>
        </View>
        <Icon d={icons.chevronRight} color={palette.textMuted} size={16} />
      </Pressable>
    </Card>
  );
}

export function ProjectTracker({
  data,
  onOpenUpdates,
  onOpenStage,
  onServicingLayout,
  onHandoverLayout,
  onUsableHandoverLayout,
}: {
  data: ProjectTrackerData;
  onOpenUpdates: () => void;
  onOpenStage?: (
    stageKey:
      | 'BOOKING'
      | 'FINAL_MEASUREMENT'
      | 'CLIENT_APPROVAL'
      | 'SITE_READINESS'
      | 'DISPATCH_PLANNING'
      | 'DISPATCH'
      | 'PRE_PRODUCTION'
      | 'PRODUCTION'
      | 'READY_TO_DISPATCH'
      | 'INSTALLATION'
      | 'USABLE_HANDOVER'
      | 'HANDOVER'
      | 'SERVICING',
  ) => void;
  onServicingLayout?: (y: number) => void;
  onHandoverLayout?: (y: number) => void;
  onUsableHandoverLayout?: (y: number) => void;
}) {
  const { palette } = useTheme();
  const { current, project } = data;
  const isSmallOrder = /^SO\d*-/i.test(project.lead_code);
  const allProjects = useClientProjects();
  const linkedSmallOrders = isSmallOrder
    ? []
    : (allProjects.data ?? []).filter(
        (p) =>
          p.id !== project.lead_id &&
          isSmallOrderProject(p) &&
          p.lead_code.replace(/^SO\d*-/i, '') === project.lead_code,
      );
  return (
    <View>
      <Overview data={data} />
      {!isSmallOrder ? (
        <>
          {project.completed ? (
            <ReadOnlyNotice />
          ) : current?.hold ? (
            <HoldCard stage={current} />
          ) : current ? (
            <CurrentStageCard stage={current} servicing={data.servicing} />
          ) : null}

          <PendingProjectActions
            data={data}
            onOpenDesignReview={onOpenStage ? () => onOpenStage('CLIENT_APPROVAL') : undefined}
            onOpenSiteReadiness={onOpenStage ? () => onOpenStage('SITE_READINESS') : undefined}
            onOpenDispatchPlanning={onOpenStage ? () => onOpenStage('DISPATCH_PLANNING') : undefined}
            onUsableHandoverLayout={onUsableHandoverLayout}
            onHandoverLayout={onHandoverLayout}
          />
        </>
      ) : null}

      {linkedSmallOrders.length > 0 ? (
        <View className="mt-5 gap-3">
          {linkedSmallOrders.map((so) => (
            <SmallOrderHeroCard key={so.id} smallOrder={so} />
          ))}
        </View>
      ) : null}

      <SectionHeading>Project journey</SectionHeading>
      <Card className="px-[18px] pb-1.5">
        {buildJourneyStages(data).map((stage, index, arr) => {
            const isCurrent = data.is_pre_production
              ? (stage.key as string) === 'PRE_PRODUCTION'
              : stage.key === current?.key;
            const currentIndex = data.is_pre_production
              ? arr.findIndex((s) => (s.key as string) === 'PRE_PRODUCTION')
              : current
                ? arr.findIndex((s) => s.key === current.key)
                : -1;
            const postHandover = project.completed || current?.key === 'SERVICING';
            const reached =
              postHandover ||
              (currentIndex >= 0 && index <= currentIndex) ||
              stage.status !== 'PENDING';
            const onPress = !reached
              ? undefined
              : stage.key === 'BOOKING' && data.booking && onOpenStage
                ? () => onOpenStage('BOOKING')
                : stage.key === 'FINAL_MEASUREMENT' && data.final_measurement && onOpenStage
                  ? () => onOpenStage('FINAL_MEASUREMENT')
                  : stage.key === 'CLIENT_APPROVAL' &&
                      (data.client_docs || data.client_approval) &&
                      onOpenStage
                    ? () => onOpenStage('CLIENT_APPROVAL')
                    : stage.key === 'SITE_READINESS' && data.site_readiness && onOpenStage
                      ? () => onOpenStage('SITE_READINESS')
                      : stage.key === 'DISPATCH_PLANNING' && data.dispatch_planning && onOpenStage
                        ? () => onOpenStage('DISPATCH_PLANNING')
                        : stage.key === 'DISPATCH' && data.dispatch && onOpenStage
                          ? () => onOpenStage('DISPATCH')
                        : (stage.key as string) === 'PRE_PRODUCTION' && onOpenStage
                          ? () => onOpenStage('PRE_PRODUCTION')
                        : stage.key === 'PRODUCTION' && onOpenStage
                          ? () => onOpenStage('PRODUCTION')
                          : stage.key === 'READY_TO_DISPATCH' && onOpenStage
                            ? () => onOpenStage('READY_TO_DISPATCH')
                            : stage.key === 'INSTALLATION' && data.installation && onOpenStage
                            ? () => onOpenStage('INSTALLATION')
                            : (stage.key as string) === 'USABLE_HANDOVER' && data.usable_handover && onOpenStage
                              ? () => onOpenStage('USABLE_HANDOVER')
                              : stage.key === 'HANDOVER' && data.final_handover && onOpenStage
                                ? () => onOpenStage('HANDOVER')
                                : undefined;

            return (
              <Milestone
                key={stage.key}
                stage={stage}
                current={isCurrent}
                last={index === arr.length - 1}
                onPress={onPress}
              />
            );
          })}
      </Card>

      {!isSmallOrder ? (
        <>
      {(() => {
        const servicingStage = data.stages.find((s) => s.key === 'SERVICING');
        if (!servicingStage) return null;
        const { palette } = useTheme();
        const services = data.servicing?.services ?? [];
        const hasCompletedService = services.some((s) => s.status === 'completed');
        const nextService = services.find(
          (s) => s.status !== 'completed' && s.status !== 'rejected',
        );
        const allDone = Boolean(data.servicing?.completed) || !nextService;
        const scheduledStr = nextService ? formatMonthYear(nextService.scheduled_for) : null;
        return (
          <View
            onLayout={(e) => onServicingLayout?.(e.nativeEvent.layout.y)}
          >
            <SectionHeading>Servicing</SectionHeading>
            <Card className="px-[18px] pb-3">
              <Milestone
                stage={servicingStage}
                current={servicingStage.key === current?.key}
                last
                onPress={hasCompletedService && onOpenStage ? () => onOpenStage('SERVICING') : undefined}
              />
              {!allDone && nextService ? (
                <View
                  className="mt-2 pt-3"
                  style={{ borderTopWidth: 1, borderTopColor: palette.border }}
                >
                  <View
                    className="flex-row items-center justify-between gap-3 rounded-2xl px-3.5 py-3"
                    style={{
                      backgroundColor: palette.surfaceMuted,
                      borderWidth: 1,
                      borderColor: palette.border,
                    }}
                  >
                    <View className="flex-1">
                      <Text
                        className="font-sora-semibold text-[13px]"
                        style={{ color: palette.text }}
                      >
                        {`Next: ${formatServiceOrdinal(nextService.service_no)} Service${nextService.service_type === 'amc' ? ' (AMC)' : ''}`}
                      </Text>
                      <Text
                        className="mt-0.5 font-madefor text-[12px]"
                        style={{ color: palette.textMuted }}
                      >
                        {`Scheduled${scheduledStr ? ` · ${scheduledStr}` : ' · To be confirmed'}`}
                      </Text>
                    </View>
                    <View
                      className="rounded-full px-2.5 py-1"
                      style={{ backgroundColor: palette.surface }}
                    >
                      <Text
                        className="font-madefor-semibold text-[11px]"
                        style={{ color: palette.textMuted }}
                      >
                        Upcoming
                      </Text>
                    </View>
                  </View>
                </View>
              ) : null}
            </Card>
          </View>
        );
      })()}

      <SectionHeading>Latest update</SectionHeading>
      {data.latest_update ? (
        <Card className="p-[18px]">
          <UpdateBody update={data.latest_update} compact />
          <ViewAllButton onPress={onOpenUpdates} />
        </Card>
      ) : (
        <Card className="p-[18px]">
          <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: palette.textMuted }}>
            Updates from our team will appear here as your project moves ahead.
          </Text>
        </Card>
      )}
        </>
      ) : null}

      <BrandMark />
    </View>
  );
}

function StarIcon({ filled, size = 36 }: { filled: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.8l2.8 5.7 6.3.9-4.55 4.4 1.08 6.25L12 17.1l-5.63 2.95 1.08-6.25L2.9 9.4l6.3-.9z"
        fill={filled ? '#F59E0B' : 'none'}
        stroke={filled ? '#F59E0B' : 'rgba(73,54,48,0.3)'}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function DesignApprovalActionCard({
  onPress,
  isRevision = false,
  round,
}: {
  onPress: () => void;
  isRevision?: boolean;
  round?: number;
}) {
  const { palette, isDark } = useTheme();
  return (
    <View
      className="mt-4 overflow-hidden rounded-[22px] p-4"
      style={{
        backgroundColor: isDark ? 'rgba(226,88,39,0.14)' : '#FFF7ED',
        borderWidth: 1.5,
        borderColor: 'rgba(226,88,39,0.45)',
      }}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View
          className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1"
          style={{ backgroundColor: 'rgba(226,88,39,0.18)' }}
        >
          <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.secondary }} />
          <Text className="font-madefor-semibold text-[10px] uppercase tracking-[0.7px] text-secondary">
            Action Required · Design
          </Text>
        </View>
        {isRevision ? (
          <View
            className="rounded-full px-2.5 py-1"
            style={{ backgroundColor: colors.secondary }}
          >
            <Text className="font-madefor-semibold text-[10px] uppercase tracking-[0.5px] text-white">
              {round && round > 1 ? `Revised · R${round}` : 'Revised'}
            </Text>
          </View>
        ) : null}
      </View>

      <View className="mt-3 flex-row items-center gap-3">
        <View
          className="h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.secondary }}
        >
          <Icon d={trackerIcons.file} color="#FFFFFF" size={20} />
        </View>
        <View className="flex-1">
          <Text style={{ color: palette.text }} className="font-sora-semibold text-[16px]">
            {isRevision ? 'Revised designs ready for approval' : 'Review & approve your designs'}
          </Text>
          <Text className="mt-0.5 font-madefor text-[12.5px] leading-[18px]" style={{ color: palette.textMuted }}>
            {isRevision
              ? 'Your design team updated the files based on your feedback.'
              : 'Tap to inspect your presentation & selections, then approve or request changes.'}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        className="mt-3.5 flex-row items-center justify-center gap-2 rounded-full bg-secondary py-3"
      >
        <Text className="font-sora-semibold text-[14px] text-white">
          {isRevision ? 'Review Revised Designs' : 'Review & Approve Designs'}
        </Text>
        <Icon d={trackerIcons.arrow} color="#FFFFFF" size={16} />
      </TouchableOpacity>
    </View>
  );
}

function DispatchPlanningActionCard({ onPress }: { onPress: () => void }) {
  const { palette, isDark } = useTheme();
  return (
    <View
      className="mt-4 overflow-hidden rounded-[22px] p-4"
      style={{
        backgroundColor: isDark ? 'rgba(226,88,39,0.14)' : '#FFF7ED',
        borderWidth: 1.5,
        borderColor: 'rgba(226,88,39,0.45)',
      }}
    >
      <View
        className="flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1"
        style={{ backgroundColor: 'rgba(226,88,39,0.18)' }}
      >
        <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.secondary }} />
        <Text className="font-madefor-semibold text-[10.5px] uppercase tracking-[0.8px] text-secondary">
          Action Required · Dispatch Planning
        </Text>
      </View>

      <View className="mt-3 flex-row items-center gap-3">
        <View
          className="h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.secondary }}
        >
          <Icon d={trackerIcons.clock} color="#FFFFFF" size={20} />
        </View>
        <View className="flex-1">
          <Text style={{ color: palette.text }} className="font-sora-semibold text-[16px]">
            Share delivery & site details
          </Text>
          <Text className="mt-0.5 font-madefor text-[12.5px] leading-[18px]" style={{ color: palette.textMuted }}>
            Confirm your preferred dispatch date, lift availability, and on-site contact.
          </Text>
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        className="mt-3.5 flex-row items-center justify-center gap-2 rounded-full bg-secondary py-3"
      >
        <Text className="font-sora-semibold text-[14px] text-white">
          Fill Dispatch Form
        </Text>
        <Icon d={trackerIcons.arrow} color="#FFFFFF" size={16} />
      </TouchableOpacity>
    </View>
  );
}

function SiteReadinessActionCard({ onPress }: { onPress: () => void }) {
  const { palette, isDark } = useTheme();
  return (
    <View
      className="mt-4 overflow-hidden rounded-[22px] p-4"
      style={{
        backgroundColor: isDark ? 'rgba(226,88,39,0.14)' : '#FFF7ED',
        borderWidth: 1.5,
        borderColor: 'rgba(226,88,39,0.45)',
      }}
    >
      <View
        className="flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1"
        style={{ backgroundColor: 'rgba(226,88,39,0.18)' }}
      >
        <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.secondary }} />
        <Text className="font-madefor-semibold text-[10.5px] uppercase tracking-[0.8px] text-secondary">
          Action Required · Site Readiness
        </Text>
      </View>

      <View className="mt-3 flex-row items-center gap-3">
        <View
          className="h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.secondary }}
        >
          <Icon d={trackerIcons.check} color="#FFFFFF" size={20} />
        </View>
        <View className="flex-1">
          <Text style={{ color: palette.text }} className="font-sora-semibold text-[16px]">
            Confirm site readiness
          </Text>
          <Text className="mt-0.5 font-madefor text-[12.5px] leading-[18px]" style={{ color: palette.textMuted }}>
            Review and update the site readiness checklist so delivery and installation can proceed smoothly.
          </Text>
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        className="mt-3.5 flex-row items-center justify-center gap-2 rounded-full bg-secondary py-3"
      >
        <Text className="font-sora-semibold text-[14px] text-white">
          Open Checklist
        </Text>
        <Icon d={trackerIcons.arrow} color="#FFFFFF" size={16} />
      </TouchableOpacity>
    </View>
  );
}

export function PendingProjectActions({
  data,
  onOpenDesignReview,
  onOpenSiteReadiness,
  onOpenDispatchPlanning,
  onUsableHandoverLayout,
  onHandoverLayout,
}: {
  data: ProjectTrackerData | undefined;
  onOpenDesignReview?: () => void;
  onOpenSiteReadiness?: () => void;
  onOpenDispatchPlanning?: () => void;
  onUsableHandoverLayout?: (y: number) => void;
  onHandoverLayout?: (y: number) => void;
}) {
  if (!data) return null;
  const needsDesignReview = Boolean(data.client_docs?.review?.can_decide && onOpenDesignReview);
  const needsSiteReadiness = Boolean(
    data.current?.key === 'SITE_READINESS' &&
      data.site_readiness &&
      !data.site_readiness.completed &&
      onOpenSiteReadiness,
  );
  const needsDispatchPlanning = Boolean(
    data.needs_dispatch_planning_details && onOpenDispatchPlanning,
  );
  const needsUsableConfirm = Boolean(data.needs_usable_handover_confirmation);
  const needsUsableFeedback = Boolean(
    data.usable_handover && data.can_give_usable_handover_feedback && !data.usable_handover_feedback,
  );
  const needsFinalConfirm = Boolean(data.needs_final_handover_confirmation);
  const needsFinalFeedback = Boolean(
    data.can_give_handover_feedback && !data.handover_feedback,
  );
  const needsServicingFeedback = Boolean(
    data.pending_servicing_feedback ||
      (data.can_give_servicing_feedback && !data.servicing_feedback),
  );

  if (
    !needsDesignReview &&
    !needsSiteReadiness &&
    !needsDispatchPlanning &&
    !needsUsableConfirm &&
    !needsUsableFeedback &&
    !needsFinalConfirm &&
    !needsFinalFeedback &&
    !needsServicingFeedback
  ) {
    return null;
  }

  return (
    <View>
      {needsDesignReview && onOpenDesignReview ? (
        <DesignApprovalActionCard
          onPress={onOpenDesignReview}
          isRevision={Boolean(
            (data.client_docs?.review?.round ?? 1) > 1 ||
              data.client_docs?.review?.change_request,
          )}
          round={data.client_docs?.review?.round}
        />
      ) : null}

      {needsSiteReadiness && onOpenSiteReadiness ? (
        <SiteReadinessActionCard onPress={onOpenSiteReadiness} />
      ) : null}

      {needsDispatchPlanning && onOpenDispatchPlanning ? (
        <DispatchPlanningActionCard onPress={onOpenDispatchPlanning} />
      ) : null}

      {needsUsableConfirm ? (
        <View onLayout={(e) => onUsableHandoverLayout?.(e.nativeEvent.layout.y)}>
          <UsableHandoverConfirmSection leadId={data.project.lead_id} />
        </View>
      ) : null}

      {needsFinalConfirm ? (
        <View onLayout={(e) => onHandoverLayout?.(e.nativeEvent.layout.y)}>
          <FinalHandoverConfirmSection leadId={data.project.lead_id} />
        </View>
      ) : null}

      {needsUsableFeedback ? (
        <View onLayout={(e) => onUsableHandoverLayout?.(e.nativeEvent.layout.y)}>
          <UsableHandoverFeedbackSection data={data} />
        </View>
      ) : null}

      {needsFinalFeedback ? (
        <View onLayout={(e) => onHandoverLayout?.(e.nativeEvent.layout.y)}>
          <HandoverFeedbackSection data={data} />
        </View>
      ) : null}

      {needsServicingFeedback ? <ServicingFeedbackSection data={data} /> : null}
    </View>
  );
}

function FinalHandoverConfirmSection({ leadId }: { leadId: number }) {
  const { palette } = useTheme();
  const confirmMutation = useConfirmFinalHandover(leadId);
  return (
    <Card className="mt-4 border border-secondary/25 p-[18px]">
      <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
        Confirmation Needed · Final Handover
      </Text>
      <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[16px]">
        Confirm Final Handover
      </Text>
      <Text className="mt-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
        All final handover documents have been uploaded. Please confirm below so your project can be marked as complete.
      </Text>
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={confirmMutation.isPending}
        onPress={() => confirmMutation.mutate()}
        className="mt-3.5 items-center rounded-[12px] bg-secondary py-3"
      >
        <Text className="font-madefor-semibold text-[14px] text-white">
          {confirmMutation.isPending ? 'Confirming...' : 'Confirm'}
        </Text>
      </TouchableOpacity>
      {confirmMutation.isError ? (
        <Text className="mt-2 font-madefor text-[12px] text-[#DC2626]">
          {(confirmMutation.error as { response?: { data?: { message?: string } }; message?: string })
            ?.response?.data?.message ||
            (confirmMutation.error as Error)?.message ||
            'Failed to confirm. Please try again.'}
        </Text>
      ) : null}
    </Card>
  );
}

function UsableHandoverConfirmSection({ leadId }: { leadId: number }) {
  const { palette } = useTheme();
  const confirmMutation = useConfirmUsableHandover(leadId);
  return (
    <Card className="mt-4 border border-secondary/25 p-[18px]">
      <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
        Confirmation Needed · Usable Handover
      </Text>
      <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[16px]">
        Confirm Usable Handover
      </Text>
      <Text className="mt-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
        Usable handover has been completed. Please confirm below so your project can move to Final Handover.
      </Text>
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={confirmMutation.isPending}
        onPress={() => confirmMutation.mutate()}
        className="mt-3.5 items-center rounded-[12px] bg-secondary py-3"
      >
        <Text className="font-madefor-semibold text-[14px] text-white">
          {confirmMutation.isPending ? 'Confirming...' : 'Confirm'}
        </Text>
      </TouchableOpacity>
      {confirmMutation.isError ? (
        <Text className="mt-2 font-madefor text-[12px] text-[#DC2626]">
          {(confirmMutation.error as { response?: { data?: { message?: string } }; message?: string })
            ?.response?.data?.message ||
            (confirmMutation.error as Error)?.message ||
            'Failed to confirm. Please try again.'}
        </Text>
      ) : null}
    </Card>
  );
}

function FeedbackThankYouModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        className="flex-1 items-center justify-center bg-black/45 px-6"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-[330px] items-center rounded-[24px] bg-white p-6"
        >
          <View
            className="h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: '#DCFCE7' }}
          >
            <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
              <Path
                d="M20 6L9 17l-5-5"
                stroke="#15803D"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
          <Text className="mt-4 text-center font-sora-semibold text-[18px] text-primary">
            Thank you!
          </Text>
          <Text
            className="mt-1.5 text-center font-madefor text-[13px] leading-[19px]"
            style={{ color: muted }}
          >
            Your feedback has been submitted and helps us serve you better.
          </Text>
          <Pressable
            onPress={onClose}
            className="mt-5 w-full items-center rounded-[12px] bg-secondary py-3 active:opacity-85"
          >
            <Text className="font-madefor-semibold text-[14px] text-white">Done</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function UsableHandoverFeedbackSection({ data }: { data: ProjectTrackerData }) {
  const { palette } = useTheme();
  const submitMutation = useSubmitUsableHandoverFeedback(data.project.lead_id);
  const [open, setOpen] = useState(false);
  const [thankYouOpen, setThankYouOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [remarks, setRemarks] = useState('');

  if (data.usable_handover_feedback) {
    const uf = data.usable_handover_feedback;
    return (
      <>
        <Card className="mt-4 p-[18px]">
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[16px]">
          Your Usable Handover Feedback (Submitted)
        </Text>
        <View className="mt-2.5 flex-row gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <StarIcon key={n} filled={uf.rating >= n} size={22} />
          ))}
        </View>
        {uf.remarks ? (
          <Text className="mt-2 font-madefor text-[14px] leading-[20px]" style={{ color: palette.textMuted }}>
            {`“${uf.remarks}”`}
          </Text>
        ) : null}
        <Text className="mt-2 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          Submitted on {format(parseISO(uf.submitted_at), 'd MMM yyyy')}
        </Text>
      </Card>
      <FeedbackThankYouModal visible={thankYouOpen} onClose={() => setThankYouOpen(false)} />
      </>
    );
  }

  if (!open) {
    return (
      <Card className="mt-4 border border-secondary/25 p-[18px]">
        <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
          Action Needed · Usable Handover
        </Text>
        <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[16px]">
          Share your usable handover feedback
        </Text>
        <Text className="mt-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
          Your usable handover is complete! Tap below to rate your experience.
        </Text>
        <Pressable
          onPress={() => setOpen(true)}
          className="mt-3.5 items-center rounded-[14px] bg-secondary py-3 active:opacity-85"
        >
          <Text className="font-madefor-semibold text-[14px] text-white">Give Feedback</Text>
        </Pressable>
      </Card>
    );
  }

  return (
    <Card className="mt-4 border border-secondary/25 p-[18px]">
      <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
        Action Needed · Usable Handover
      </Text>
      <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[16px]">
        Usable Handover Feedback
      </Text>
      <Text className="mt-1 font-madefor text-[14px] leading-[20px]" style={{ color: palette.textMuted }}>
        How was your usable handover experience? Was everything ready for use as expected?
      </Text>

      <View className="my-4 flex-row justify-center gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => {
              setRating((prev) => (prev === n ? n - 1 : n));
              void Haptics.selectionAsync();
            }}
            hitSlop={4}
          >
            <StarIcon filled={rating >= n} size={36} />
          </Pressable>
        ))}
      </View>

      <TextInput
        value={remarks}
        onChangeText={setRemarks}
        placeholder="Additional comments (optional)"
        placeholderTextColor={palette.textMuted}
        multiline
        maxLength={2000}
        className="min-h-[92px] rounded-[16px] px-4 py-3 font-madefor text-[15px]"
        style={{
          textAlignVertical: 'top',
          backgroundColor: palette.surfaceMuted,
          borderWidth: 1,
          borderColor: palette.border,
          color: palette.text,
        }}
      />

      <View className="mt-4 flex-row gap-2.5">
        <Pressable
          onPress={() => setOpen(false)}
          style={{ borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface }}
          className="flex-1 items-center rounded-[14px] py-3 active:opacity-80"
        >
          <Text style={{ color: palette.text }} className="font-madefor-semibold text-[14px]">Cancel</Text>
        </Pressable>
        <Pressable
          disabled={rating === 0 || submitMutation.isPending}
          onPress={() => {
            if (rating === 0) return;
            submitMutation.mutate(
              { rating, remarks: remarks.trim() || null },
              {
                onSuccess: () => {
                  setOpen(false);
                  setThankYouOpen(true);
                },
                onError: () => {
                  Alert.alert('Error', 'Could not submit feedback. Please try again.');
                },
              },
            );
          }}
          className="flex-1 items-center rounded-[14px] py-3 active:opacity-85"
          style={{
            backgroundColor: rating === 0 ? 'rgba(73,54,48,0.2)' : colors.secondary,
          }}
        >
          <Text className="font-madefor-semibold text-[14px] text-white">
            {submitMutation.isPending ? 'Submitting...' : 'Submit Feedback'}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

function HandoverFeedbackSection({ data }: { data: ProjectTrackerData }) {
  const { palette } = useTheme();
  const submitMutation = useSubmitHandoverFeedback(data.project.lead_id);
  const [open, setOpen] = useState(false);
  const [thankYouOpen, setThankYouOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [remarks, setRemarks] = useState('');

  if (data.handover_feedback) {
    const hf = data.handover_feedback;
    return (
      <>
        <Card className="mt-4 p-[18px]">
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[16px]">
          Your Final Handover Feedback (Submitted)
        </Text>
        <View className="mt-2.5 flex-row gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <StarIcon key={n} filled={hf.rating >= n} size={22} />
          ))}
        </View>
        {hf.remarks ? (
          <Text className="mt-2 font-madefor text-[14px] leading-[20px]" style={{ color: palette.textMuted }}>
            {`“${hf.remarks}”`}
          </Text>
        ) : null}
        <Text className="mt-2 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          Submitted on {format(parseISO(hf.submitted_at), 'd MMM yyyy')}
        </Text>
      </Card>
      <FeedbackThankYouModal visible={thankYouOpen} onClose={() => setThankYouOpen(false)} />
      </>
    );
  }

  if (!open) {
    return (
      <Card className="mt-4 border border-secondary/25 p-[18px]">
        <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
          Action Needed · Final Handover
        </Text>
        <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[16px]">
          Share your final handover feedback
        </Text>
        <Text className="mt-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
          Your final handover is complete! Tap below to rate your experience.
        </Text>
        <Pressable
          onPress={() => setOpen(true)}
          className="mt-3.5 items-center rounded-[14px] bg-secondary py-3 active:opacity-85"
        >
          <Text className="font-madefor-semibold text-[14px] text-white">Give Feedback</Text>
        </Pressable>
      </Card>
    );
  }

  return (
    <Card className="mt-4 border border-secondary/25 p-[18px]">
      <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
        Action Needed · Final Handover
      </Text>
      <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[16px]">
        Final Handover Feedback
      </Text>
      <Text className="mt-1 font-madefor text-[14px] leading-[20px]" style={{ color: palette.textMuted }}>
        How was your final handover experience? Was everything delivered and handed over to your
        satisfaction?
      </Text>

      <View className="my-4 flex-row justify-center gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => {
              setRating((prev) => (prev === n ? n - 1 : n));
              void Haptics.selectionAsync();
            }}
            hitSlop={4}
          >
            <StarIcon filled={rating >= n} size={36} />
          </Pressable>
        ))}
      </View>

      <TextInput
        value={remarks}
        onChangeText={setRemarks}
        placeholder="Additional comments (optional)"
        placeholderTextColor={palette.textMuted}
        multiline
        maxLength={2000}
        className="min-h-[92px] rounded-[16px] px-4 py-3 font-madefor text-[15px]"
        style={{
          textAlignVertical: 'top',
          backgroundColor: palette.surfaceMuted,
          borderWidth: 1,
          borderColor: palette.border,
          color: palette.text,
        }}
      />

      <View className="mt-4 flex-row gap-2.5">
        <Pressable
          onPress={() => setOpen(false)}
          style={{ borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface }}
          className="flex-1 items-center rounded-[14px] py-3 active:opacity-80"
        >
          <Text style={{ color: palette.text }} className="font-madefor-semibold text-[14px]">Cancel</Text>
        </Pressable>
        <Pressable
          disabled={rating === 0 || submitMutation.isPending}
          onPress={() => {
            if (rating === 0) return;
            submitMutation.mutate(
              { rating, remarks: remarks.trim() || null },
              {
                onSuccess: () => {
                  setOpen(false);
                  setThankYouOpen(true);
                },
                onError: () => {
                  Alert.alert('Error', 'Could not submit feedback. Please try again.');
                },
              },
            );
          }}
          className="flex-1 items-center rounded-[14px] py-3 active:opacity-85"
          style={{
            backgroundColor: rating === 0 ? 'rgba(73,54,48,0.2)' : colors.secondary,
          }}
        >
          <Text className="font-madefor-semibold text-[14px] text-white">
            {submitMutation.isPending ? 'Submitting...' : 'Submit Feedback'}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

function ServicingFeedbackSection({
  data,
  pendingService,
  leadIdOverride,
  submittedFeedback,
}: {
  data?: ProjectTrackerData;
  pendingService?: {
    service_schedule_id: number;
    service_no: number;
    service_type: 'free' | 'amc';
  } | null;
  leadIdOverride?: number;
  submittedFeedback?: ServicingFeedback | null;
}) {
  const { palette } = useTheme();
  const leadId = leadIdOverride ?? data?.project.lead_id;
  const targetService = pendingService ?? data?.pending_servicing_feedback ?? null;
  const existingFeedback = submittedFeedback ?? (targetService ? null : data?.servicing_feedback);
  const rawSubmitMutation = useSubmitServicingFeedback(leadId);
  const submitMutation = {
    isPending: rawSubmitMutation.isPending,
    mutate: (
      p: { rating: number; remarks: string | null },
      opts?: Parameters<typeof rawSubmitMutation.mutate>[1],
    ) =>
      rawSubmitMutation.mutate(
        {
          ...p,
          ...(targetService ? { service_schedule_id: targetService.service_schedule_id } : {}),
        },
        opts,
      ),
  };
  const [open, setOpen] = useState(false);
  const [thankYouOpen, setThankYouOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [remarks, setRemarks] = useState('');

  const serviceTitle = targetService
    ? `${formatServiceOrdinal(targetService.service_no)} Service${
        targetService.service_type === 'amc' ? ' (AMC)' : ''
      }`
    : 'Servicing';

  if (existingFeedback) {
    const sf = existingFeedback;
    return (
      <>
        <Card className="mt-4 p-[18px]">
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[16px]">
          {targetService ? `${serviceTitle} Feedback (Submitted)` : 'Your Servicing Feedback (Submitted)'}
        </Text>
        <View className="mt-2.5 flex-row gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <StarIcon key={n} filled={sf.rating >= n} size={22} />
          ))}
        </View>
        {sf.remarks ? (
          <Text className="mt-2 font-madefor text-[14px] leading-[20px]" style={{ color: palette.textMuted }}>
            {`“${sf.remarks}”`}
          </Text>
        ) : null}
        <Text className="mt-2 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          Submitted on {format(parseISO(sf.submitted_at), 'd MMM yyyy')}
        </Text>
      </Card>
      <FeedbackThankYouModal visible={thankYouOpen} onClose={() => setThankYouOpen(false)} />
      </>
    );
  }

  if (!open) {
    return (
      <Card className="mt-4 border border-secondary/25 p-[18px]">
        <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
          {targetService ? `Action Needed · ${serviceTitle}` : 'Action Needed'}
        </Text>
        <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[16px]">
          {targetService ? `Share feedback for ${serviceTitle}` : 'Share your servicing feedback'}
        </Text>
        <Text className="mt-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
          {targetService
            ? `Your ${serviceTitle.toLowerCase()} is complete! Tap below to rate your experience.`
            : 'Your servicing is complete! Tap below to rate your experience.'}
        </Text>
        <Pressable
          onPress={() => setOpen(true)}
          className="mt-3.5 items-center rounded-[14px] bg-secondary py-3 active:opacity-85"
        >
          <Text className="font-madefor-semibold text-[14px] text-white">Give Feedback</Text>
        </Pressable>
      </Card>
    );
  }

  return (
    <Card className="mt-4 border border-secondary/25 p-[18px]">
      <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
        {targetService ? `Action Needed · ${serviceTitle}` : 'Action Needed'}
      </Text>
      <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[16px]">
        {targetService ? `${serviceTitle} Feedback` : 'Servicing Feedback'}
      </Text>
      <Text className="mt-1 font-madefor text-[14px] leading-[20px]" style={{ color: palette.textMuted }}>
        How was your servicing experience? Was our team on time and did everything meet your
        expectations?
      </Text>

      <View className="my-4 flex-row justify-center gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => {
              setRating((prev) => (prev === n ? n - 1 : n));
              void Haptics.selectionAsync();
            }}
            hitSlop={4}
          >
            <StarIcon filled={rating >= n} size={36} />
          </Pressable>
        ))}
      </View>

      <TextInput
        value={remarks}
        onChangeText={setRemarks}
        placeholder="Additional comments (optional)"
        placeholderTextColor={palette.textMuted}
        multiline
        maxLength={2000}
        className="min-h-[92px] rounded-[16px] px-4 py-3 font-madefor text-[15px]"
        style={{
          textAlignVertical: 'top',
          backgroundColor: palette.surfaceMuted,
          borderWidth: 1,
          borderColor: palette.border,
          color: palette.text,
        }}
      />

      <View className="mt-4 flex-row gap-2.5">
        <Pressable
          onPress={() => setOpen(false)}
          style={{ borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface }}
          className="flex-1 items-center rounded-[14px] py-3 active:opacity-80"
        >
          <Text style={{ color: palette.text }} className="font-madefor-semibold text-[14px]">Cancel</Text>
        </Pressable>
        <Pressable
          disabled={rating === 0 || submitMutation.isPending}
          onPress={() => {
            if (rating === 0) return;
            submitMutation.mutate(
              { rating, remarks: remarks.trim() || null },
              {
                onSuccess: () => {
                  setOpen(false);
                  setThankYouOpen(true);
                },
                onError: () => {
                  Alert.alert('Error', 'Could not submit feedback. Please try again.');
                },
              },
            );
          }}
          className="flex-1 items-center rounded-[14px] py-3 active:opacity-85"
          style={{
            backgroundColor: rating === 0 ? 'rgba(73,54,48,0.2)' : colors.secondary,
          }}
        >
          <Text className="font-madefor-semibold text-[14px] text-white">
            {submitMutation.isPending ? 'Submitting...' : 'Submit Feedback'}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

export function ReadyToDispatchDetailsView({
  readyToDispatch,
}: {
  readyToDispatch: ProjectTrackerData['ready_to_dispatch'];
}) {
  const { palette, isDark } = useTheme();
  const files = readyToDispatch?.files ?? [];
  const photos = files.filter((f) => f.kind === 'image');
  const docs = files.filter((f) => f.kind !== 'image');
  const latestUpload = files.reduce<string | null>((latest, f) => {
    if (!f.uploaded_at) return latest;
    if (!latest) return f.uploaded_at;
    return new Date(f.uploaded_at).getTime() > new Date(latest).getTime() ? f.uploaded_at : latest;
  }, null);
  const isReady = files.length > 0;

  const statusCard = (
    <View className="mt-4 flex-row gap-3">
      <Card className="flex-1 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            className="font-madefor-medium text-[11px] uppercase tracking-[0.6px]"
            style={{ color: palette.textMuted }}
          >
            RTD Status
          </Text>
          <View
            className="h-8 w-8 items-center justify-center rounded-full"
            style={{
              backgroundColor: isReady
                ? isDark
                  ? 'rgba(59,110,76,0.24)'
                  : '#E5F2E8'
                : isDark
                  ? 'rgba(245,158,11,0.2)'
                  : '#FEF3C7',
            }}
          >
            <Icon
              d={isReady ? trackerIcons.check : trackerIcons.clock}
              color={isReady ? (isDark ? '#6EE7B7' : '#3B6E4C') : isDark ? '#FBBF24' : '#B45309'}
              size={16}
            />
          </View>
        </View>
        <Text
          style={{ color: palette.text }}
          className="mt-2.5 font-sora-semibold text-[16px]"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {isReady ? 'Files uploaded' : 'Pending upload'}
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          {latestUpload ? `Updated ${formatDay(latestUpload)}` : 'Awaiting site photos'}
        </Text>
      </Card>

      <Card className="flex-1 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            className="font-madefor-medium text-[11px] uppercase tracking-[0.6px]"
            style={{ color: palette.textMuted }}
          >
            Attachments
          </Text>
          <View
            className="h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: 'rgba(226,88,39,0.12)' }}
          >
            <Icon d={trackerIcons.image} color={colors.secondary} size={16} />
          </View>
        </View>
        <Text
          style={{ color: palette.text }}
          className="mt-2.5 font-sora-semibold text-[20px]"
          numberOfLines={1}
        >
          {String(files.length)}
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          {`${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} · ${docs.length} ${docs.length === 1 ? 'file' : 'files'}`}
        </Text>
      </Card>
    </View>
  );

  return (
    <HandoverPackView
      badgeLabel="Ready to Dispatch"
      title="Ready to dispatch"
      subtitle="Site readiness photos and pre-dispatch verification files."
      headerSlot={statusCard}
      sections={[
        {
          title: 'Current Site Photos',
          subtitle: 'Photos captured before moving to Site Readiness',
          docs: photos,
        },
        {
          title: 'Documents & Files',
          subtitle: 'Supporting files uploaded at Ready to Dispatch',
          docs,
        },
      ]}
      emptyTitle="No files uploaded yet"
      emptySubtitle="Site photos and files uploaded at Ready to Dispatch will appear here."
    />
  );
}

type HandoverSection = {
  title: string;
  subtitle: string;
  docs: TrackerDocument[];
  remark?: string | null;
};

function PackSections({
  sections,
  emptyTitle,
  emptySubtitle,
  compactTop = false,
}: {
  sections: HandoverSection[];
  emptyTitle: string;
  emptySubtitle: string;
  compactTop?: boolean;
}) {
  const { palette } = useTheme();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [viewerImages, setViewerImages] = useState<{ uri: string; name?: string }[]>([]);

  const visibleSections = sections.filter((s) => s.docs.length > 0);

  const openPhotoGallery = (images: TrackerDocument[], startIndex: number) => {
    setViewerImages(images.map((img) => ({ uri: img.url, name: img.name })));
    setViewerIndex(startIndex);
  };

  return (
    <View>
      {visibleSections.length ? (
        visibleSections.map((section, sectionIdx) => {
          const images = section.docs.filter((d) => d.kind === 'image');
          const files = section.docs.filter((d) => d.kind !== 'image');
          return (
            <View
              key={section.title}
              className={compactTop && sectionIdx === 0 ? 'mt-1' : 'mt-6'}
            >
              <View className="mb-2.5 flex-row items-center justify-between px-1">
                <View className="flex-1 pr-3">
                  <Text className="font-sora-semibold text-[15px]" style={{ color: palette.text }}>
                    {section.title}
                  </Text>
                  <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                    {section.subtitle}
                  </Text>
                </View>
                <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: palette.surfaceMuted }}>
                  <Text className="font-madefor-semibold text-[12px]" style={{ color: palette.text }}>
                    {section.docs.length}
                  </Text>
                </View>
              </View>

              <View className="gap-3">
                {images.length > 0 ? (
                  <View className="flex-row flex-wrap gap-2">
                    {images.map((img, idx) => (
                      <Pressable
                        key={img.id}
                        accessibilityRole="imagebutton"
                        accessibilityLabel={`View ${img.name}`}
                        onPress={() => openPhotoGallery(images, idx)}
                        className="h-[98px] w-[31.5%] overflow-hidden rounded-2xl active:opacity-80"
                        style={{ backgroundColor: palette.surfaceMuted }}
                      >
                        <Image
                          source={{ uri: img.url }}
                          contentFit="cover"
                          transition={150}
                          style={{ width: '100%', height: '100%' }}
                        />
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {files.length > 0 ? (
                  <View className="gap-2.5">
                    {files.map((doc) => (
                      <DocumentRow key={doc.id} document={doc} />
                    ))}
                  </View>
                ) : null}

                {section.remark ? (
                  <View
                    style={{ backgroundColor: palette.surfaceMuted, borderWidth: 1, borderColor: palette.border }}
                    className="rounded-2xl px-3.5 py-2.5"
                  >
                    <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                      Remark: <Text style={{ color: palette.text }}>{section.remark}</Text>
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })
      ) : (
        <Card className={compactTop ? 'mt-1 items-center px-6 py-8' : 'mt-5 items-center px-6 py-8'}>
          <View
            className="h-12 w-12 items-center justify-center rounded-full"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            <Icon d={trackerIcons.file} color={palette.textMuted} size={22} />
          </View>
          <Text style={{ color: palette.text }} className="mt-3 font-sora-semibold text-[15px]">
            {emptyTitle}
          </Text>
          <Text
            className="mt-1 text-center font-madefor text-[13px] leading-[19px]"
            style={{ color: palette.textMuted }}
          >
            {emptySubtitle}
          </Text>
        </Card>
      )}

      <UniversalImageViewer
        visible={viewerIndex !== null}
        images={viewerImages}
        initialIndex={viewerIndex ?? 0}
        allowDownload={false}
        onClose={() => setViewerIndex(null)}
      />
    </View>
  );
}

function HandoverPackView({
  badgeLabel,
  title,
  subtitle,
  sections,
  emptyTitle,
  emptySubtitle,
  headerSlot,
  footerSlot,
}: {
  badgeLabel: string;
  title: string;
  subtitle: string;
  sections: HandoverSection[];
  emptyTitle: string;
  emptySubtitle: string;
  headerSlot?: ReactNode;
  footerSlot?: ReactNode;
}) {
  const { isDark } = useTheme();
  const visibleSections = sections.filter((s) => s.docs.length > 0);
  const allDocs = visibleSections.flatMap((s) => s.docs);
  const photoCount = allDocs.filter((d) => d.kind === 'image').length;
  const fileCount = allDocs.length - photoCount;

  return (
    <View>
      {/* Summary hero card */}
      <View
        className="overflow-hidden rounded-[24px] bg-primary p-5"
        style={[
          cardShadow,
          isDark ? { borderWidth: 1, borderColor: 'rgba(245,239,234,0.16)' } : undefined,
        ]}
      >
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-row items-center gap-2 rounded-full bg-white/15 px-3 py-1">
            <View
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colors.secondary }}
            />
            <Text className="font-madefor-semibold text-[11px] uppercase tracking-[0.8px] text-white">
              {badgeLabel}
            </Text>
          </View>
          {allDocs.length > 0 ? (
            <Text className="font-madefor-medium text-[12px] text-white/75">
              {`${allDocs.length} ${allDocs.length === 1 ? 'item' : 'items'}`}
            </Text>
          ) : null}
        </View>

        <Text className="mt-3 font-sora-semibold text-[20px] leading-[26px] text-white">
          {title}
        </Text>
        <Text className="mt-1 font-madefor text-[13px] leading-[19px] text-white/75">
          {subtitle}
        </Text>

        {allDocs.length > 0 ? (
          <View className="mt-4 flex-row flex-wrap gap-2">
            {photoCount > 0 ? (
              <View className="flex-row items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5">
                <Icon d={trackerIcons.image} color="#FFFFFF" size={14} />
                <Text className="font-madefor-medium text-[12px] text-white">
                  {`${photoCount} ${photoCount === 1 ? 'photo' : 'photos'}`}
                </Text>
              </View>
            ) : null}
            {fileCount > 0 ? (
              <View className="flex-row items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5">
                <Icon d={trackerIcons.file} color="#FFFFFF" size={14} />
                <Text className="font-madefor-medium text-[12px] text-white">
                  {`${fileCount} ${fileCount === 1 ? 'document' : 'documents'}`}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {headerSlot}

      <PackSections
        sections={sections}
        emptyTitle={emptyTitle}
        emptySubtitle={emptySubtitle}
      />

      {footerSlot}
    </View>
  );
}

export function UsableHandoverDetailsView({
  leadId,
  usableHandover,
  data,
}: {
  leadId?: number;
  usableHandover: ProjectTrackerData['usable_handover'];
  data?: ProjectTrackerData;
}) {
  const { isDark } = useTheme();
  const confirmSlot =
    usableHandover?.completed && !usableHandover?.client_confirmed && leadId !== undefined ? (
      <UsableHandoverConfirmSection leadId={leadId} />
    ) : usableHandover?.client_confirmed ? (
      <View
        style={{
          backgroundColor: isDark ? 'rgba(34,197,94,0.16)' : '#F0FDF4',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(74,222,128,0.3)' : 'rgba(21,128,61,0.25)',
        }}
        className="mt-4 rounded-[20px] p-4"
      >
        <Text
          className="font-sora-semibold text-[14px]"
          style={{ color: isDark ? '#4ADE80' : '#15803D' }}
        >
          Usable Handover Confirmed
        </Text>
      </View>
    ) : null;
  const headerSlot =
    confirmSlot || data?.usable_handover_feedback ? (
      <View>
        {confirmSlot}
        {data?.usable_handover_feedback ? <UsableHandoverFeedbackSection data={data} /> : null}
      </View>
    ) : null;

  return (
    <HandoverPackView
      badgeLabel="Usable Handover Pack"
      title="Your usable handover pack"
      subtitle="Site photos and usable handover records."
      footerSlot={headerSlot}
      sections={[
        {
          title: 'Site Photos',
          subtitle: 'Space ready for initial use',
          docs: usableHandover?.site_photos ?? [],
        },
        {
          title: 'Handover Documents',
          subtitle: 'Usable handover checklists & records',
          docs: usableHandover?.handover_documents ?? [],
        },
      ]}
      emptyTitle="No usable handover documents yet"
      emptySubtitle="Your usable handover site photos and documents will appear here once uploaded."
    />
  );
}

export function HandoverDetailsView({
  leadId,
  finalHandover,
  data,
}: {
  leadId?: number;
  finalHandover: FinalHandoverSummary | null | undefined;
  data?: ProjectTrackerData;
}) {
  const { isDark } = useTheme();
  const confirmSlot =
    (finalHandover?.docs_complete || finalHandover?.completed) &&
    !finalHandover?.client_confirmed &&
    leadId !== undefined ? (
      <FinalHandoverConfirmSection leadId={leadId} />
    ) : finalHandover?.client_confirmed ? (
      <View
        style={{
          backgroundColor: isDark ? 'rgba(34,197,94,0.16)' : '#F0FDF4',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(74,222,128,0.3)' : 'rgba(21,128,61,0.25)',
        }}
        className="mt-4 rounded-[20px] p-4"
      >
        <Text
          className="font-sora-semibold text-[14px]"
          style={{ color: isDark ? '#4ADE80' : '#15803D' }}
        >
          Final Handover Confirmed
        </Text>
      </View>
    ) : null;
  const headerSlot =
    confirmSlot || data?.handover_feedback ? (
      <View>
        {confirmSlot}
        {data?.handover_feedback ? <HandoverFeedbackSection data={data} /> : null}
      </View>
    ) : null;

  return (
    <HandoverPackView
      badgeLabel="Final Handover Pack"
      title="Your Final Handover documents"
      subtitle="Site photos, warranty cards, care booklet, and quality inspection records."
      footerSlot={headerSlot}
      sections={[
        {
          title: 'Final Site Photos',
          subtitle: 'Completed space after installation',
          docs: finalHandover?.final_site_photos ?? [],
        },
        {
          title: 'Warranty Card',
          subtitle: 'Coverage & product warranty details',
          docs: finalHandover?.warranty_card_photos ?? [],
        },
        {
          title: 'Final Handover Booklet',
          subtitle: 'Care guide & usage instructions',
          docs: finalHandover?.booklet_photos ?? [],
        },
        {
          title: 'Final Handover Form',
          subtitle: 'Signed Final Handover confirmation',
          docs: finalHandover?.form_photos ?? [],
        },
        {
          title: 'QC Documents',
          subtitle: 'Final quality inspection checklist',
          docs: finalHandover?.qc_documents ?? [],
        },
        {
          title: 'AMC Documents',
          subtitle: 'Annual maintenance contract details',
          docs: finalHandover?.amc_documents ?? [],
        },
      ]}
      emptyTitle="No Final Handover documents yet"
      emptySubtitle="Your final site photos, warranty cards, and Final Handover records will appear here once uploaded."
    />
  );
}

export const formatServiceOrdinal = (n: number) => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  if (n % 10 === 1) return `${n}st`;
  if (n % 10 === 2) return `${n}nd`;
  if (n % 10 === 3) return `${n}rd`;
  return `${n}th`;
};

export function ServicingDetailsView({
  servicing,
  project,
}: {
  servicing: ProjectTrackerData['servicing'];
  project: ProjectTrackerData['project'];
}) {
  const { palette, isDark } = useTheme();
  const [viewerImages, setViewerImages] = useState<{ uri: string; name?: string }[]>([]);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const services = servicing?.services ?? [];
  const completedCount = services.filter((s) => s.status === 'completed').length;
  const pendingCount = services.filter((s) => s.status !== 'completed' && s.status !== 'rejected').length;
  const allDone = Boolean(servicing?.completed) || (services.length > 0 && pendingCount === 0);

  return (
    <View className="gap-5">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-3.5 h-14 w-14 items-center justify-center rounded-full"
          style={{
            backgroundColor: allDone
              ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
              : isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7',
          }}
        >
          <Icon
            d={allDone ? trackerIcons.check : trackerIcons.clock}
            color={allDone ? (isDark ? '#4ADE80' : '#255F3A') : (isDark ? '#FBBF24' : '#B45309')}
            size={24}
          />
        </View>
        <View
          className="mb-2 rounded-full px-3 py-1"
          style={{
            backgroundColor: isDark ? 'rgba(226,88,39,0.16)' : '#FBEAE2',
          }}
        >
          <Text
            className="font-madefor-semibold text-[11px] uppercase tracking-[0.8px]"
            style={{ color: colors.secondary }}
          >
            Servicing & AMC
          </Text>
        </View>
        <Text
          className="text-center font-sora-bold text-[22px] tracking-[-0.4px]"
          style={{ color: palette.text }}
        >
          {allDone ? 'All services completed' : 'Servicing schedule'}
        </Text>
        <Text
          className="mt-1.5 text-center font-madefor text-[14px] leading-5"
          style={{ color: palette.textMuted }}
        >
          {project.name || project.lead_code
            ? `${project.name || project.lead_code} · Scheduled maintenance and post-handover visits.`
            : 'Scheduled maintenance and post-handover service visits.'}
        </Text>
      </View>

      <View className="flex-row gap-3">
        <Card className="flex-1 p-4">
          <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            Completed
          </Text>
          <Text className="mt-1 font-sora-semibold text-[22px]" style={{ color: palette.text }}>
            {completedCount}
            <Text className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
              {` / ${services.length}`}
            </Text>
          </Text>
        </Card>
        <Card className="flex-1 p-4">
          <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            Upcoming
          </Text>
          <Text className="mt-1 font-sora-semibold text-[22px]" style={{ color: palette.text }}>
            {pendingCount}
          </Text>
        </Card>
      </View>

      {services.length === 0 ? (
        <Card className="items-center p-6">
          <Text className="font-sora-semibold text-[16px]" style={{ color: palette.text }}>
            No services scheduled yet
          </Text>
          <Text
            className="mt-1.5 text-center font-madefor text-[13px] leading-5"
            style={{ color: palette.textMuted }}
          >
            Your service visits and completion reports will appear here once scheduled.
          </Text>
        </Card>
      ) : (
        <View className="gap-3">
          {services.map((svc) => {
            const isDone = svc.status === 'completed';
            const isRejected = svc.status === 'rejected';
            const scheduledStr = formatMonthYear(svc.scheduled_for);
            const completedStr = svc.completed_at ? formatDay(svc.completed_at) : null;
            const statusLabel = isDone ? 'Completed' : isRejected ? 'Skipped' : 'Pending';
            const statusBg = isDone
              ? isDark ? 'rgba(34,197,94,0.18)' : '#DCFCE7'
              : isRejected
                ? isDark ? 'rgba(239,68,68,0.18)' : '#FEE2E2'
                : palette.surfaceMuted;
            const statusFg = isDone
              ? isDark ? '#4ADE80' : '#15803D'
              : isRejected
                ? isDark ? '#F87171' : '#B91C1C'
                : palette.textMuted;

            return (
              <Card key={svc.id} className="p-[18px]">
                <View className="flex-row items-center justify-between gap-3">
                  <View className="flex-1">
                    <Text className="font-sora-semibold text-[16px]" style={{ color: palette.text }}>
                      {`${formatServiceOrdinal(svc.service_no)} Service`}
                    </Text>
                    <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                      {svc.service_type === 'amc' ? 'AMC Maintenance Visit' : 'Standard Service Visit'}
                    </Text>
                  </View>
                  <View className="rounded-full px-3 py-1" style={{ backgroundColor: statusBg }}>
                    <Text className="font-madefor-semibold text-[11px]" style={{ color: statusFg }}>
                      {statusLabel}
                    </Text>
                  </View>
                </View>

                <View
                  className="mt-3.5 gap-2.5 pt-3.5"
                  style={{ borderTopWidth: 1, borderTopColor: palette.border }}
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                      Scheduled Month
                    </Text>
                    <Text className="font-madefor-semibold text-[13px]" style={{ color: palette.text }}>
                      {scheduledStr ?? 'To be confirmed'}
                    </Text>
                  </View>
                  {completedStr ? (
                    <View className="flex-row items-center justify-between">
                      <Text className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                        Completed On
                      </Text>
                      <Text
                        className="font-madefor-semibold text-[13px]"
                        style={{ color: isDark ? '#4ADE80' : '#15803D' }}
                      >
                        {completedStr}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {svc.completion_remark ? (
                  <View
                    className="mt-3.5 rounded-2xl px-3.5 py-3"
                    style={{
                      backgroundColor: palette.surfaceMuted,
                      borderWidth: 1,
                      borderColor: palette.border,
                    }}
                  >
                    <Text
                      className="font-madefor-semibold text-[11px] uppercase tracking-[0.6px]"
                      style={{ color: palette.textMuted }}
                    >
                      Completion Remarks
                    </Text>
                    <Text
                      className="mt-1 font-madefor text-[13px] leading-[19px]"
                      style={{ color: palette.text }}
                    >
                      {svc.completion_remark}
                    </Text>
                  </View>
                ) : null}

                {(() => {
                  const docs = svc.documents?.length
                    ? svc.documents
                    : svc.document
                      ? [svc.document]
                      : [];
                  if (docs.length === 0) return null;
                  const images = docs.filter((d) => d.kind === 'image');
                  const files = docs.filter((d) => d.kind !== 'image');
                  return (
                    <View className="mt-3.5 gap-2.5">
                      <Text
                        className="font-madefor-semibold text-[11px] uppercase tracking-[0.6px]"
                        style={{ color: palette.textMuted }}
                      >
                        {docs.length === 1 ? 'Completion Document' : `Completion Documents (${docs.length})`}
                      </Text>
                      {images.length > 0 ? (
                        <View className="flex-row flex-wrap gap-2">
                          {images.map((img, idx) => (
                            <Pressable
                              key={img.id}
                              accessibilityRole="imagebutton"
                              accessibilityLabel={`View ${img.name}`}
                              onPress={() => {
                                setViewerImages(images.map((item) => ({ uri: item.url, name: item.name })));
                                setViewerIndex(idx);
                              }}
                              className={
                                images.length === 1
                                  ? 'h-44 w-full overflow-hidden rounded-2xl active:opacity-85'
                                  : 'h-[98px] w-[31.5%] overflow-hidden rounded-2xl active:opacity-85'
                              }
                              style={{
                                backgroundColor: palette.surfaceMuted,
                                borderWidth: 1,
                                borderColor: palette.border,
                              }}
                            >
                              <Image
                                source={{ uri: img.url }}
                                contentFit="cover"
                                transition={150}
                                style={{ width: '100%', height: '100%' }}
                              />
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                      {files.length > 0 ? (
                        <View className="gap-2">
                          {files.map((doc) => (
                            <DocumentRow key={doc.id} document={doc} />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })()}

                {svc.feedback || svc.can_give_feedback ? (
                  <ServicingFeedbackSection
                    leadIdOverride={project.lead_id}
                    pendingService={{
                      service_schedule_id: svc.id,
                      service_no: svc.service_no,
                      service_type: svc.service_type,
                    }}
                    submittedFeedback={svc.feedback}
                  />
                ) : null}
              </Card>
            );
          })}
        </View>
      )}

      <UniversalImageViewer
        visible={viewerIndex !== null}
        images={viewerImages}
        initialIndex={viewerIndex ?? 0}
        allowDownload={false}
        onClose={() => setViewerIndex(null)}
      />
    </View>
  );
}

export function ProductionDetailsView({
  production,
}: {
  production: ProductionSummary | null | undefined;
}) {
  const { palette } = useTheme();
  const erdFormatted = formatDay(production?.erd_date);
  const boxesCard = (
    <View className="mt-4 flex-row gap-3">
      <Card className="flex-1 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            className="font-madefor-medium text-[11px] uppercase tracking-[0.6px]"
            style={{ color: palette.textMuted }}
          >
            Total Boxes
          </Text>
          <View
            className="h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: 'rgba(226,88,39,0.12)' }}
          >
            <Icon d={trackerIcons.box} color={colors.secondary} size={16} />
          </View>
        </View>
        <Text
          style={{ color: palette.text }}
          className="mt-2.5 font-sora-semibold text-[20px]"
          numberOfLines={1}
        >
          {production?.no_of_boxes != null ? String(production.no_of_boxes) : 'Not set'}
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          {production?.no_of_boxes != null ? 'Packed units' : 'Pending count'}
        </Text>
      </Card>

      <Card className="flex-1 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            className="font-madefor-medium text-[11px] uppercase tracking-[0.6px]"
            style={{ color: palette.textMuted }}
          >
            Est. Ready Date
          </Text>
          <View
            className="h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: 'rgba(59,130,246,0.14)' }}
          >
            <Icon d={trackerIcons.clock} color="#3B82F6" size={16} />
          </View>
        </View>
        <Text
          style={{ color: palette.text }}
          className="mt-2.5 font-sora-semibold text-[18px]"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {erdFormatted ?? 'TBA'}
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          {erdFormatted ? 'Production ERD' : 'To be confirmed'}
        </Text>
      </Card>
    </View>
  );

  return (
    <HandoverPackView
      badgeLabel="Production Pack"
      title="Production details"
      subtitle="Boxes count, woodwork, hardware, and QC photos."
      headerSlot={boxesCard}
      sections={[
        {
          title: 'Woodwork',
          subtitle: 'Woodwork drawings & production files',
          docs: production?.woodwork_files ?? [],
          remark: production?.woodwork_remark,
        },
        {
          title: 'Hardware',
          subtitle: 'Hardware specifications & fittings',
          docs: production?.hardware_files ?? [],
          remark: production?.hardware_remark,
        },
        {
          title: 'QC Photos',
          subtitle: 'Quality inspection photos before dispatch',
          docs: production?.qc_photos ?? [],
        },
      ]}
      emptyTitle="No production files yet"
      emptySubtitle="Woodwork files, hardware details, and QC photos will appear here once uploaded."
    />
  );
}

function Overview({ data }: { data: ProjectTrackerData }) {
  const { isDark } = useTheme();
  const { project, current, expected_completion: expected } = data;
  const isScheduledCurrent =
    current?.key === 'SITE_READINESS' || current?.key === 'FINAL_MEASUREMENT';
  const isServicingCurrent = current?.key === 'SERVICING';
  const nextService = isServicingCurrent
    ? data.servicing?.services?.find((s) => s.status !== 'completed' && s.status !== 'rejected')
    : undefined;
  const nextServiceDate = nextService ? formatMonthYear(nextService.scheduled_for) : null;
  const allServicesDone = isServicingCurrent && Boolean(data.servicing?.completed);
  const headerDate = isScheduledCurrent
    ? (current?.latest_expected_date ?? current?.original_expected_date ?? expected.latest)
    : expected.latest;
  const headerLabel = isScheduledCurrent
    ? 'Scheduled on'
    : isServicingCurrent
      ? nextService
        ? `Next: ${formatServiceOrdinal(nextService.service_no)} Service${
            nextService.service_type === 'amc' ? ' (AMC)' : ''
          }`
        : allServicesDone
          ? 'Servicing status'
          : 'Next service'
      : 'Expected completion';
  const headerValue = isServicingCurrent
    ? nextService
      ? (nextServiceDate ?? 'To be confirmed')
      : allServicesDone
        ? 'All completed'
        : 'To be confirmed'
    : (formatDay(headerDate) ?? 'To be confirmed');
  const changed =
    !isScheduledCurrent &&
    !isServicingCurrent &&
    Boolean(expected.latest && expected.original && expected.latest !== expected.original);

  return (
    <View
      className="rounded-[28px] bg-primary px-5 pb-5 pt-[22px]"
      style={isDark ? { borderWidth: 1, borderColor: 'rgba(245,239,234,0.16)' } : undefined}
    >
      <View className="flex-row items-center justify-between gap-3">
        <Text className="font-madefor text-[12px] uppercase tracking-[1px] text-white/70">
          {`Booking · ${project.lead_code}`}
        </Text>
        <StatusChip
          status={project.completed ? 'COMPLETED' : (current?.status ?? 'PENDING')}
          onDark
        />
      </View>
      <Text
        accessibilityRole="header"
        className="mt-2 font-sora-semibold text-[26px] leading-[32px] tracking-[-0.5px] text-white"
      >
        {project.name}
      </Text>
      {project.site_address ? (
        <Text numberOfLines={2} className="mt-1 font-madefor text-[13px] text-white/70">
          {project.site_address}
        </Text>
      ) : null}

      {project.completed ? (
        <View className="mt-5 flex-row items-center gap-3.5 border-t border-white/15 pt-[18px]">
          <View
            className="h-12 w-12 items-center justify-center rounded-full"
            style={{ backgroundColor: '#16A34A' }}
          >
            <Icon d={trackerIcons.check} color="#FFFFFF" size={24} />
          </View>
          <View className="flex-1">
            <Text className="font-sora-semibold text-[17px] text-white">
              {project.completed_at
                ? `Handed over on ${formatDay(project.completed_at)}`
                : 'Handed over'}
            </Text>
            <Text className="mt-0.5 font-madefor text-[13px] text-white/70">
              {`All ${project.milestones_total} milestones completed`}
            </Text>
          </View>
        </View>
      ) : (
        <View className="mt-5 flex-row gap-4 border-t border-white/15 pt-[18px]">
          <View className="flex-1">
            <Text className="font-madefor text-[12px] text-white/70">Current stage</Text>
            <Text className="mt-1 font-sora-semibold text-[17px] text-white">
              {current?.name ?? '—'}
            </Text>
          </View>
          <View className="flex-1">
            <Text className="font-madefor text-[12px] text-white/70">{headerLabel}</Text>
            <Text className="mt-1 font-sora-semibold text-[17px] text-white">{headerValue}</Text>
            {changed ? (
              <Text className="mt-0.5 font-madefor text-[12px] text-white/70">
                {`Originally ${formatDay(expected.original)}`}
              </Text>
            ) : null}
          </View>
        </View>
      )}

      <MilestoneBar data={data} />
    </View>
  );
}

/** One segment per stage; no percentage, per the brief. */
function MilestoneBar({ data }: { data: ProjectTrackerData }) {
  const { project, current } = data;
  const journeyStages = buildJourneyStages(data);
  const completedCount = journeyStages.filter((s) => s.status === 'COMPLETED').length;
  const totalCount = journeyStages.length;
  const currentKey = data.is_pre_production ? 'PRE_PRODUCTION' : current?.key;
  return (
    <View
      className="mt-5"
      accessible
      accessibilityLabel={`${completedCount} of ${totalCount} milestones completed`}
    >
      <View className="flex-row gap-1">
        {journeyStages.map((stage) => {
          const color =
            stage.status === 'COMPLETED'
              ? '#4ADE80'
              : (stage.key as string) === currentKey
                ? stage.status === 'ON_HOLD'
                  ? '#FBBF24'
                  : stage.status === 'DELAYED'
                    ? '#F87171'
                    : colors.secondary
                : 'rgba(255,255,255,0.2)';
          return (
            <View
              key={stage.key}
              className="h-1.5 flex-1 rounded-full"
              style={{ backgroundColor: color }}
            />
          );
        })}
      </View>
      {project.completed ? null : (
        <Text className="mt-2 font-madefor text-[12px] text-white/70">
          {`${completedCount} of ${totalCount} milestones completed`}
        </Text>
      )}
    </View>
  );
}

function Detail({ label, children }: PropsWithChildren<{ label: string }>) {
  const { palette } = useTheme();
  return (
    <View className="w-[47%]">
      <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
        {label}
      </Text>
      <View className="mt-1">{children}</View>
    </View>
  );
}

function DetailText({ children, struck = false }: { children: string; struck?: boolean }) {
  const { palette } = useTheme();
  return (
    <Text
      className="font-madefor-semibold text-[14px]"
      style={
        struck ? { color: palette.textMuted, textDecorationLine: 'line-through' } : { color: palette.text }
      }
    >
      {children}
    </Text>
  );
}

function CurrentStageCard({
  stage,
  servicing,
}: {
  stage: CurrentStage;
  servicing?: ProjectTrackerData['servicing'];
}) {
  const { palette } = useTheme();
  const nextService =
    stage.key === 'SERVICING'
      ? servicing?.services?.find((s) => s.status !== 'completed' && s.status !== 'rejected')
      : undefined;
  const nextServiceDate = nextService ? formatMonthYear(nextService.scheduled_for) : null;
  const allServicesDone = stage.key === 'SERVICING' && Boolean(servicing?.completed);

  return (
    <Card className="mt-4">
      <View className="flex-row items-center justify-between">
        <Text
          className="font-madefor-medium text-[12px] uppercase tracking-[1px]"
          style={{ color: palette.textMuted }}
        >
          Current stage
        </Text>
        <StatusChip status={stage.status} />
      </View>
      <Text className="mt-2 font-sora-semibold text-[22px] tracking-[-0.4px]" style={{ color: palette.text }}>
        {stage.name}
      </Text>
      <Text className="mt-1.5 font-madefor text-[14px] leading-[21px]" style={{ color: palette.textMuted }}>
        {stage.description}
      </Text>

      <View className="mt-[18px] flex-row flex-wrap justify-between gap-y-3.5">
        {stage.key === 'INSTALLATION' ? (
          <Detail label="Started on">
            <DetailText>{formatDay(stage.started_at) ?? '—'}</DetailText>
          </Detail>
        ) : null}
        <Detail label="Responsible team">
          <DetailText>{stage.department}</DetailText>
        </Detail>
        {stage.key === 'SERVICING' && nextService ? (
          <Detail
            label={`Next: ${formatServiceOrdinal(nextService.service_no)} Service${
              nextService.service_type === 'amc' ? ' (AMC)' : ''
            }`}
          >
            <DetailText>{nextServiceDate ?? 'To be confirmed'}</DetailText>
          </Detail>
        ) : allServicesDone ? (
          <Detail label="Servicing status">
            <DetailText>All services completed</DetailText>
          </Detail>
        ) : (
          <StageDates stage={stage} />
        )}
      </View>

      {stage.remark ? (
        <View className="mt-4 rounded-2xl p-3.5" style={{ backgroundColor: palette.surfaceMuted }}>
          <View className="flex-row items-center justify-between">
            <Text className="font-madefor-semibold text-[12px]" style={{ color: palette.text }}>
              Latest remark
            </Text>
            {stage.remark_at ? (
              <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                {formatDateTime(stage.remark_at)}
              </Text>
            ) : null}
          </View>
          <Text className="mt-1.5 font-madefor text-[14px] leading-[21px]" style={{ color: palette.text }}>
            {stage.remark}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

/** Original and latest approved dates; the original is struck through once revised. */
function StageDates({ stage }: { stage: TrackerStage }) {
  const displayDate = stage.latest_expected_date ?? stage.original_expected_date;
  const dateLabel =
    stage.key === 'SITE_READINESS' || stage.key === 'FINAL_MEASUREMENT'
      ? 'Scheduled on'
      : 'Expected completion';
  if (!displayDate) {
    return (
      <Detail label={dateLabel}>
        <DetailText>
          {stage.key === 'DISPATCH' ? 'Dispatch to be scheduled' : 'Date to be confirmed'}
        </DetailText>
      </Detail>
    );
  }
  if (!stage.revised) {
    return (
      <Detail label={dateLabel}>
        <DetailText>{formatDay(displayDate)!}</DetailText>
      </Detail>
    );
  }
  return (
    <>
      <Detail label="Original expected">
        <DetailText struck>{formatDay(stage.original_expected_date)!}</DetailText>
      </Detail>
      <Detail label="Latest expected">
        <View className="flex-row items-center gap-1.5">
          <DetailText>{formatDay(stage.latest_expected_date)!}</DetailText>
          <View className="rounded-md px-1.5 py-0.5" style={{ backgroundColor: '#FEF3C7' }}>
            <Text className="font-madefor-semibold text-[11px]" style={{ color: '#92400E' }}>
              Revised
            </Text>
          </View>
        </View>
      </Detail>
    </>
  );
}

function ItemStatuses({ stage }: { stage: TrackerStage }) {
  const { palette } = useTheme();
  if (!stage.items) return null;
  return (
    <View
      className="mt-[18px] pt-3.5"
      style={{ borderTopWidth: 1, borderTopColor: palette.border }}
    >
      <Text
        className="font-madefor-medium text-[12px] uppercase tracking-[1px]"
        style={{ color: palette.textMuted }}
      >
        Your items
      </Text>
      <View className="mt-2.5 gap-2.5">
        {stage.items.map((item) => (
          <View key={item.id} className="flex-row items-center justify-between gap-3">
            <Text numberOfLines={1} className="flex-1 font-madefor-medium text-[14px]" style={{ color: palette.text }}>
              {item.title}
            </Text>
            <StatusChip status={item.status} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** On Hold / Delayed: reason and action are always shown, with the dates that apply. */
function HoldCard({ stage }: { stage: CurrentStage }) {
  const { palette, isDark } = useTheme();
  const hold = stage.hold!;
  const onHold = hold.status === 'ON_HOLD';
  const tone = onHold
    ? {
        border: isDark ? 'rgba(252,211,77,0.35)' : '#FCD34D',
        head: isDark ? 'rgba(245,158,11,0.14)' : '#FFFBEB',
        line: isDark ? 'rgba(252,211,77,0.22)' : '#FDE68A',
        icon: isDark ? '#FBBF24' : '#B45309',
        iconBg: isDark ? 'rgba(245,158,11,0.22)' : '#FEF3C7',
        title: isDark ? '#FDE68A' : '#78350F',
        sub: isDark ? '#FCD34D' : '#92400E',
      }
    : {
        border: isDark ? 'rgba(252,165,165,0.35)' : '#FCA5A5',
        head: isDark ? 'rgba(239,68,68,0.14)' : '#FEF2F2',
        line: isDark ? 'rgba(252,165,165,0.22)' : '#FECACA',
        icon: isDark ? '#F87171' : '#B91C1C',
        iconBg: isDark ? 'rgba(239,68,68,0.22)' : '#FEE2E2',
        title: isDark ? '#FECACA' : '#7F1D1D',
        sub: isDark ? '#FCA5A5' : '#991B1B',
      };

  return (
    <View
      className="mt-4 overflow-hidden rounded-[24px] border"
      style={[cardShadow, { backgroundColor: palette.surface, borderColor: tone.border }]}
    >
      <View
        className="flex-row items-center gap-3 border-b px-5 py-4"
        style={{ backgroundColor: tone.head, borderColor: tone.line }}
      >
        <View
          className="h-10 w-10 items-center justify-center rounded-full"
          style={{ backgroundColor: tone.iconBg }}
        >
          <Icon d={onHold ? trackerIcons.pause : trackerIcons.clock} color={tone.icon} size={20} />
        </View>
        <View className="flex-1">
          <Text className="font-sora-semibold text-[17px]" style={{ color: tone.title }}>
            {`${stage.name} is ${onHold ? 'on hold' : 'delayed'}`}
          </Text>
          {hold.since ? (
            <Text className="font-madefor text-[12px]" style={{ color: tone.sub }}>
              {`Since ${formatDay(hold.since)}`}
            </Text>
          ) : null}
        </View>
      </View>

      <View className="gap-4 px-5 pb-5 pt-[18px]">
        {!onHold && stage.revised ? (
          <View
            className="flex-row items-center justify-between rounded-2xl p-3.5"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            <View>
              <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                Original date
              </Text>
              <View className="mt-1">
                <DetailText struck>{formatDay(stage.original_expected_date) ?? '—'}</DetailText>
              </View>
            </View>
            <Icon d={trackerIcons.arrow} color={palette.textMuted} size={20} />
            <View className="items-end">
              <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                Revised date
              </Text>
              <Text style={{ color: palette.text }} className="mt-1 font-madefor-bold text-[15px]">
                {formatDay(stage.latest_expected_date)}
              </Text>
            </View>
          </View>
        ) : null}

        <HoldText label="Reason" text={hold.reason} />
        <HoldText label={onHold ? 'What we’re doing' : 'Our action plan'} text={hold.action} />

        {onHold ? (
          <View
            className="flex-row justify-between rounded-2xl p-3.5"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            <View className="w-[47%]">
              <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                Expected to resume
              </Text>
              <Text style={{ color: palette.text }} className="mt-1 font-madefor-bold text-[15px]">
                {formatDay(hold.resume_date) ?? 'To be confirmed'}
              </Text>
            </View>
            <View className="w-[47%]">
              <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                Responsible team
              </Text>
              <Text style={{ color: palette.text }} className="mt-1 font-madefor-bold text-[15px]">
                {stage.department}
              </Text>
            </View>
          </View>
        ) : null}

        <ItemStatuses stage={stage} />
      </View>
    </View>
  );
}

function HoldText({ label, text }: { label: string; text: string | null }) {
  const { palette } = useTheme();
  if (!text) return null;
  return (
    <View>
      <Text
        className="font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
        style={{ color: palette.textMuted }}
      >
        {label}
      </Text>
      <Text className="mt-1 font-madefor text-[14px] leading-[21px]" style={{ color: palette.text }}>
        {text}
      </Text>
    </View>
  );
}

function ReadOnlyNotice() {
  const { palette } = useTheme();
  return (
    <View
      className="mt-3.5 flex-row items-start gap-2.5 rounded-2xl border p-3.5"
      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
    >
      <Icon d={trackerIcons.lock} color={palette.textMuted} size={18} />
      <Text className="flex-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
        This project is complete and its tracker is now read-only. For any service need, please
        contact your Shambhala team.
      </Text>
    </View>
  );
}

/** One stage on the journey: a node and connecting line on the left, details on the right. */
function Milestone({
  stage,
  current,
  last,
  onPress,
}: {
  stage: TrackerStage;
  current: boolean;
  last: boolean;
  onPress?: () => void;
}) {
  const { palette, isDark } = useTheme();
  const done = stage.status === 'COMPLETED';
  const meta = isDark ? darkStatusMeta[stage.status] : statusMeta[stage.status];
  const isScheduledStage =
    stage.key === 'FINAL_MEASUREMENT' || stage.key === 'SITE_READINESS';
  const caption = done
    ? `Completed${stage.completed_at ? ` · ${formatDay(stage.completed_at)}` : ''}`
    : current
      ? isScheduledStage && stage.status === 'IN_PROGRESS'
        ? stage.latest_expected_date
          ? `Scheduled on ${formatDay(stage.latest_expected_date)}`
          : meta.label
        : `${meta.label}${
            stage.latest_expected_date
              ? ` · expected ${formatDay(stage.latest_expected_date)}`
              : stage.key === 'DISPATCH'
                ? ' · dispatch to be scheduled'
                : ''
          }`
      : stage.latest_expected_date
        ? `${isScheduledStage ? 'Scheduled on' : 'Expected'} ${formatDay(stage.latest_expected_date)}`
        : stage.key === 'DISPATCH'
          ? 'Dispatch to be scheduled'
          : 'Date to be confirmed';
  const captionColor = current
    ? stage.status === 'IN_PROGRESS'
      ? isDark
        ? '#FB923C'
        : '#C2410C'
      : meta.fg
    : palette.textMuted;

  const displayName = stage.name.replace(/\b([a-z])/g, (ch) => ch.toUpperCase());

  const content = (
    <View className="flex-row items-center justify-between gap-3">
      <View className="flex-1">
        <Text
          className="font-sora-semibold text-[15px] leading-7"
          style={{ color: !done && !current ? palette.textMuted : palette.text }}
        >
          {displayName}
        </Text>
        <Text
          className={`text-[13px] leading-[18px] ${current ? 'font-madefor-semibold' : 'font-madefor'}`}
          style={{ color: captionColor }}
        >
          {caption}
        </Text>
      </View>
      {onPress ? <Icon d={icons.chevronRight} color={palette.textMuted} size={16} /> : null}
    </View>
  );

  return (
    <View
      className="flex-row"
      accessible={!onPress}
      accessibilityLabel={`${displayName}. ${caption}`}
    >
      <View className="w-7 items-center">
        {done ? (
          <View
            className="h-7 w-7 items-center justify-center rounded-full"
            style={{ backgroundColor: '#16A34A' }}
          >
            <Icon d={trackerIcons.check} color="#FFFFFF" size={15} />
          </View>
        ) : current ? (
          <View
            className="h-7 w-7 items-center justify-center rounded-full border-2"
            style={{
              backgroundColor: palette.surface,
              borderColor: stage.status === 'IN_PROGRESS' ? colors.secondary : meta.dot,
            }}
          >
            <View
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: stage.status === 'IN_PROGRESS' ? colors.secondary : meta.dot,
              }}
            />
          </View>
        ) : (
          <View className="h-7 w-7 items-center justify-center">
            <View
              className="h-3.5 w-3.5 rounded-full border-2"
              style={{ backgroundColor: palette.surface, borderColor: palette.border }}
            />
          </View>
        )}
        {last ? null : (
          <View
            className="my-1 w-0.5 flex-1 rounded-full"
            style={{ backgroundColor: done ? '#86EFAC' : palette.border, minHeight: 18 }}
          />
        )}
      </View>

      <View className={`ml-3.5 flex-1 ${last ? 'pb-4' : 'pb-[22px]'}`}>
        {onPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${stage.name}. ${caption}. View details`}
            onPress={onPress}
            className="active:opacity-60"
          >
            {content}
          </Pressable>
        ) : (
          content
        )}
      </View>
    </View>
  );
}

export function BookingDetailsBody({
  booking,
  project,
}: {
  booking: BookingConfirmation;
  project: ProjectTrackerData['project'];
}) {
  // Sensitive payment amounts (MRP, total booking value, advance, balance) are
  // temporarily hidden until visibility rules are finalized.
  // const mrp = booking.mrp_value;
  // const total = booking.total_booking_value;
  // const advance = booking.advance_received ?? 0;
  // const balance = total !== null ? Math.max(total - advance, 0) : null;
  // const paidPct = total && total > 0 ? Math.min(Math.max((advance / total) * 100, 0), 100) : 0;
  // const savings = mrp !== null && total !== null && mrp > total ? mrp - total : 0;
  const { palette, isDark } = useTheme();
  const confirmedDay = booking.confirmed_at ? formatDay(booking.confirmed_at) : null;

  return (
    <View className="gap-5">
      {/* Centered confirmation hero */}
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8' }}
        >
          <View
            className="h-7 w-7 items-center justify-center rounded-full border-[1.8px]"
            style={{ borderColor: isDark ? '#6EE7B7' : '#3B6E4C' }}
          >
            <Icon d={trackerIcons.check} color={isDark ? '#6EE7B7' : '#3B6E4C'} size={14} />
          </View>
        </View>
        <Text style={{ color: palette.text }} className="text-center font-sora-semibold text-[26px] tracking-[-0.7px]">
          Booking confirmed<Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px]" style={{ color: palette.textMuted }}>
          Your dream space is one step closer.
        </Text>

        <View className="mt-4 items-center">
          <View className="flex-row items-center gap-2">
            <Icon d={icons.armchair} color={colors.secondary} size={16} />
            <Text style={{ color: palette.text }} numberOfLines={1} className="font-sora-semibold text-[16px]">
              {project.name}
            </Text>
          </View>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            {[project.lead_code, confirmedDay ? `Confirmed on ${confirmedDay}` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      {/* Payment Milestone Card */}
      <View
        style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}
        className="rounded-[22px] p-5"
      >
        <View className="flex-row items-center justify-between">
          <Text
            className="font-madefor-medium text-[11px] uppercase tracking-[0.8px]"
            style={{ color: palette.textMuted }}
          >
            Payment status
          </Text>
          <View className="flex-row items-center gap-1.5">
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: isDark ? '#6EE7B7' : '#2F6B43' }} />
            <Text className="font-madefor-semibold text-[12px]" style={{ color: isDark ? '#6EE7B7' : '#2F6B43' }}>
              Booking advance
            </Text>
          </View>
        </View>

        <View className="mt-4 flex-row items-end justify-between">
          <View>
            <Text className="font-sora-semibold text-[34px] leading-[38px] tracking-[-1px]" style={{ color: isDark ? '#6EE7B7' : '#2F6B43' }}>
              10%
            </Text>
            <Text className="mt-0.5 font-madefor-medium text-[13px]" style={{ color: palette.textMuted }}>
              Payment completed
            </Text>
          </View>

          <View className="items-end">
            <Text style={{ color: palette.text }} className="font-sora-semibold text-[22px] leading-[28px] tracking-[-0.6px]">
              90%
            </Text>
            <Text className="mt-0.5 font-madefor text-[13px]" style={{ color: palette.textMuted }}>
              Pending
            </Text>
          </View>
        </View>

        <View className="mt-4 h-2 overflow-hidden rounded-full" style={{ backgroundColor: palette.surfaceMuted }}>
          <View className="h-full rounded-full" style={{ width: '10%', backgroundColor: isDark ? '#6EE7B7' : '#2F6B43' }} />
        </View>

        <Text className="mt-3 font-madefor text-[12px] leading-[18px]" style={{ color: palette.textMuted }}>
          Booking advance received. Remaining balance will follow your project milestones.
        </Text>
      </View>

      {/*
        Sensitive MRP / Booking Value UI (commented out until visibility check):
        - Total booking value & MRP value
        - Advance paid & Balance amount
        - You saved gradient footer
      */}

      {booking.documents.length > 0 ? (
        <PackSections
          compactTop
          sections={[
            {
              title: 'Booking Documents',
              subtitle: 'Receipts, booking form & confirmation records',
              docs: booking.documents,
            },
          ]}
          emptyTitle="No booking documents yet"
          emptySubtitle="Booking documents will appear here once uploaded."
        />
      ) : null}
    </View>
  );
}

export function FinalMeasurementDetailsBody({
  fm,
  project,
  fmChecklist,
  scheduledAt,
}: {
  fm: FinalMeasurementSummary;
  project: ProjectTrackerData['project'];
  fmChecklist?: ProjectTrackerData['fm_checklist'];
  scheduledAt?: string | null;
}) {
  const { palette, isDark } = useTheme();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [viewerImages, setViewerImages] = useState<{ uri: string; name?: string }[]>([]);
  const [activeProductIdx, setActiveProductIdx] = useState(0);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [sectionGroupIdx, setSectionGroupIdx] = useState<Record<string, number>>({});
  const [expandedSubGroups, setExpandedSubGroups] = useState<Record<string, boolean>>({});
  const [expandedDocSections, setExpandedDocSections] = useState<Record<string, boolean>>({});
  const [activeView, setActiveView] = useState<'checklist' | 'documents'>(
    fmChecklist?.length ? 'checklist' : 'documents',
  );

  const toggleSection = (key: string, defaultOpen: boolean) => {
    setExpandedSections((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultOpen),
    }));
  };

  const toggleSubGroup = (key: string, defaultOpen: boolean) => {
    setExpandedSubGroups((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultOpen),
    }));
  };

  const toggleDocSection = (key: string, defaultOpen: boolean) => {
    setExpandedDocSections((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultOpen),
    }));
  };

  const openChecklistGallery = (images: TrackerDocument[], startIndex: number) => {
    setViewerImages(images.map((img) => ({ uri: img.url, name: img.name })));
    setViewerIndex(startIndex);
  };
  const completedDay = fm.completed_at ? formatDay(fm.completed_at) : null;
  const scheduledDay = scheduledAt ? formatDay(scheduledAt) : null;
  const hasAnyDocs = fm.measurement_documents.length > 0 || fm.site_photos.length > 0;

  const totalChecklistAttachments = (fmChecklist ?? []).reduce(
    (sum, item) =>
      sum +
      item.sections.reduce(
        (sSum, sec) =>
          sSum + sec.fields.reduce((fSum, f) => fSum + (f.docs?.length ?? 0), 0),
        0,
      ),
    0,
  );
  const totalAttachments =
    (fm.required_documents?.length ?? 0) +
    fm.measurement_documents.length +
    fm.site_photos.length +
    totalChecklistAttachments;

  const hasTopDocs =
    (fm.required_documents?.length ?? 0) > 0 ||
    fm.measurement_documents.length > 0 ||
    fm.site_photos.length > 0;
  const hasChecklist = Boolean(fmChecklist?.length);
  const selectedProduct = hasChecklist
    ? fmChecklist![Math.min(activeProductIdx, fmChecklist!.length - 1)]
    : null;
  const showDocumentsTab = !hasChecklist || activeView === 'documents';
  const showChecklistTab = hasChecklist && activeView === 'checklist';

  const isCompleted = Boolean(fm.completed_at);

  return (
    <View className="gap-4">
      {/* Centered completion/status hero + clean project info */}
      <View className="items-center px-2 pt-2">
        <View
          className="mb-3 h-12 w-12 items-center justify-center rounded-full"
          style={{
            backgroundColor: isCompleted
              ? isDark
                ? 'rgba(59,110,76,0.22)'
                : '#E5F2E8'
              : 'rgba(226,88,39,0.15)',
          }}
        >
          {isCompleted ? (
            <View
              className="h-6 w-6 items-center justify-center rounded-full border-[1.8px]"
              style={{ borderColor: isDark ? '#6EE7B7' : '#3B6E4C' }}
            >
              <Icon d={trackerIcons.check} color={isDark ? '#6EE7B7' : '#3B6E4C'} size={13} />
            </View>
          ) : (
            <Icon d={trackerIcons.clock} color={colors.secondary} size={22} />
          )}
        </View>
        <Text style={{ color: palette.text }} className="text-center font-sora-semibold text-[24px] tracking-[-0.6px]">
          {isCompleted ? 'Final measurement done' : 'Final measurement scheduled'}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1 text-center font-madefor text-[13px]" style={{ color: palette.textMuted }}>
          {[
            project.name,
            project.lead_code,
            isCompleted
              ? completedDay
                ? `Completed ${completedDay}`
                : null
              : scheduledDay
                ? `Scheduled ${scheduledDay}`
                : 'In progress',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>

      {/* Compact 2-card summary */}
      <View className="flex-row gap-3">
        <Card className="flex-1 p-3.5">
          <View className="flex-row items-center justify-between gap-2">
            <Text
              className="font-madefor-medium text-[10px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              {isCompleted ? 'Completed' : 'Status'}
            </Text>
            <View
              className="h-7 w-7 items-center justify-center rounded-full"
              style={{
                backgroundColor: isCompleted
                  ? isDark
                    ? 'rgba(59,110,76,0.22)'
                    : '#E5F2E8'
                  : 'rgba(226,88,39,0.12)',
              }}
            >
              <Icon
                d={isCompleted ? trackerIcons.check : trackerIcons.clock}
                color={isCompleted ? (isDark ? '#6EE7B7' : '#3B6E4C') : colors.secondary}
                size={13}
              />
            </View>
          </View>
          <Text
            style={{ color: palette.text }}
            className="mt-1.5 font-sora-semibold text-[15px]"
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {isCompleted ? completedDay ?? 'Done' : scheduledDay ?? 'Scheduled'}
          </Text>
          <Text className="mt-0.5 font-madefor text-[11px]" style={{ color: palette.textMuted }}>
            {isCompleted
              ? fmChecklist?.length
                ? `${fmChecklist.length} ${fmChecklist.length === 1 ? 'product' : 'products'} measured`
                : 'Site verified'
              : scheduledDay
                ? 'Scheduled visit'
                : 'Visit pending'}
          </Text>
        </Card>

        <Card className="flex-1 p-3.5">
          <View className="flex-row items-center justify-between gap-2">
            <Text
              className="font-madefor-medium text-[10px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Attachments
            </Text>
            <View
              className="h-7 w-7 items-center justify-center rounded-full"
              style={{ backgroundColor: 'rgba(226,88,39,0.12)' }}
            >
              <Icon d={trackerIcons.image} color={colors.secondary} size={13} />
            </View>
          </View>
          <Text
            style={{ color: palette.text }}
            className="mt-1.5 font-sora-semibold text-[18px]"
            numberOfLines={1}
          >
            {String(totalAttachments)}
          </Text>
          <Text className="mt-0.5 font-madefor text-[11px]" style={{ color: palette.textMuted }}>
            {totalAttachments === 1 ? 'File uploaded' : 'Files uploaded'}
          </Text>
        </Card>
      </View>

      {/* Segmented switcher when both Checklist and Documents/Notes exist */}
      {hasChecklist && (hasTopDocs || fm.notes) ? (
        <View
          className="flex-row rounded-2xl p-1"
          style={{
            backgroundColor: palette.surfaceMuted,
            borderWidth: 1,
            borderColor: palette.border,
          }}
        >
          {(
            [
              { key: 'checklist', label: `Site Checklist (${fmChecklist!.length})` },
              {
                key: 'documents',
                label: `Docs & Notes (${
                  (fm.required_documents?.length ?? 0) +
                  fm.measurement_documents.length +
                  fm.site_photos.length
                })`,
              },
            ] as const
          ).map((tab) => {
            const active = activeView === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveView(tab.key)}
                className="flex-1 items-center rounded-xl py-2.5 active:opacity-85"
                style={active ? { backgroundColor: palette.surface } : undefined}
              >
                <Text
                  className={active ? 'font-sora-semibold text-[13px]' : 'font-madefor-medium text-[13px]'}
                  style={{ color: active ? palette.text : palette.textMuted }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {showDocumentsTab ? (
        <>
          {fm.notes ? (
            <Card className="overflow-hidden">
              <View className="p-4" style={{ borderLeftWidth: 3, borderLeftColor: colors.secondary }}>
                <Text className="mb-1 font-madefor-medium text-[12px]" style={{ color: palette.textMuted }}>
                  Measurement notes
                </Text>
                <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: palette.text }}>
                  {fm.notes}
                </Text>
              </View>
            </Card>
          ) : null}

          {hasTopDocs || !hasChecklist ? (() => {
            const docSections = [
              {
                key: 'required',
                title: 'Required Documents',
                subtitle: 'Required documents submitted for measurement',
                docs: fm.required_documents ?? [],
              },
              {
                key: 'measurement',
                title: 'Measurement Documents',
                subtitle: 'Floor plans & final measurement sheets',
                docs: fm.measurement_documents,
              },
              {
                key: 'site_photos',
                title: 'Current Site Photos',
                subtitle: 'Site dimensions & condition photos',
                docs: fm.site_photos,
              },
            ].filter((s) => s.docs.length > 0);

            if (docSections.length === 0) {
              return (
                <Card className="p-5">
                  <Text className="font-sora-semibold text-[15px]" style={{ color: palette.text }}>
                    No measurement documents yet
                  </Text>
                  <Text className="mt-1 font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                    No measurement documents or site photos uploaded yet.
                  </Text>
                </Card>
              );
            }

            return (
              <View className="gap-2">
                {docSections.map((sec, sIdx) => {
                  const isOpen = expandedDocSections[sec.key] ?? sIdx === 0;
                  const images = sec.docs.filter((d) => d.kind === 'image');
                  const files = sec.docs.filter((d) => d.kind !== 'image');
                  return (
                    <View
                      key={sec.key}
                      className="overflow-hidden rounded-2xl"
                      style={{
                        backgroundColor: palette.surface,
                        borderWidth: 1,
                        borderColor: palette.border,
                      }}
                    >
                      <Pressable
                        onPress={() => toggleDocSection(sec.key, sIdx === 0)}
                        className="flex-row items-center justify-between gap-2.5 px-3 py-2.5 active:opacity-80"
                        style={
                          isOpen
                            ? { borderBottomWidth: 1, borderBottomColor: palette.border }
                            : undefined
                        }
                      >
                        <View className="flex-1 flex-row items-center gap-2.5">
                          <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                            <Path
                              d={isOpen ? 'M6 9l6 6 6-6' : icons.chevronRight}
                              stroke={isOpen ? colors.secondary : palette.textMuted}
                              strokeWidth={2.2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </Svg>
                          <View className="flex-1">
                            <Text
                              className="font-sora-semibold text-[13.5px]"
                              style={{ color: palette.text }}
                              numberOfLines={1}
                            >
                              {sec.title}
                            </Text>
                            <Text
                              className="font-madefor text-[11px]"
                              style={{ color: palette.textMuted }}
                              numberOfLines={1}
                            >
                              {sec.subtitle}
                            </Text>
                          </View>
                        </View>
                        <View
                          className="rounded-full px-2 py-0.5"
                          style={{ backgroundColor: palette.surfaceMuted }}
                        >
                          <Text
                            className="font-madefor-semibold text-[11px]"
                            style={{ color: isOpen ? colors.secondary : palette.textMuted }}
                          >
                            {sec.docs.length}
                          </Text>
                        </View>
                      </Pressable>

                      {isOpen ? (
                        <View className="gap-2.5 px-3 py-3">
                          {images.length > 0 ? (
                            <View className="flex-row flex-wrap gap-2">
                              {images.map((img, imgIdx) => (
                                <Pressable
                                  key={img.id}
                                  accessibilityRole="imagebutton"
                                  accessibilityLabel={`View ${img.name}`}
                                  onPress={() => openChecklistGallery(images, imgIdx)}
                                  className="h-[100px] w-[31%] overflow-hidden rounded-2xl active:opacity-80"
                                  style={{ backgroundColor: palette.surfaceMuted }}
                                >
                                  <Image
                                    source={{ uri: img.url }}
                                    contentFit="cover"
                                    transition={150}
                                    style={{ width: '100%', height: '100%' }}
                                  />
                                  <View
                                    className="absolute bottom-0 left-0 right-0 px-2 py-1"
                                    style={{ backgroundColor: 'rgba(0,0,0,0.58)' }}
                                  >
                                    <Text
                                      numberOfLines={1}
                                      className="font-madefor-medium text-[10px] text-white"
                                    >
                                      {img.name}
                                    </Text>
                                  </View>
                                </Pressable>
                              ))}
                            </View>
                          ) : null}
                          {files.length > 0 ? (
                            <View className="gap-2">
                              {files.map((doc) => (
                                <DocumentRow key={doc.id} document={doc} />
                              ))}
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            );
          })() : null}
        </>
      ) : null}

      {showChecklistTab && selectedProduct ? (
        <View className="gap-3">
          {fmChecklist!.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator
              persistentScrollbar
              contentContainerStyle={{ gap: 8, paddingHorizontal: 2, paddingBottom: 6 }}
            >
              {fmChecklist!.map((prod, idx) => {
                const selected = idx === Math.min(activeProductIdx, fmChecklist!.length - 1);
                return (
                  <Pressable
                    key={prod.product_type}
                    onPress={() => setActiveProductIdx(idx)}
                    className="rounded-full px-4 py-2 active:opacity-80"
                    style={{
                      backgroundColor: selected ? colors.secondary : palette.surface,
                      borderWidth: 1,
                      borderColor: selected ? colors.secondary : palette.border,
                    }}
                  >
                    <Text
                      className="font-madefor-semibold text-[13px]"
                      style={{ color: selected ? '#FFFFFF' : palette.text }}
                    >
                      {prod.product_type}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {selectedProduct.sections.length > 0 ? (
            <View className="gap-2.5">
              {selectedProduct.sections.map((sec, sIdx) => {
                const secKey = `${selectedProduct.product_type}::${sec.title}`;
                const isSecOpen = expandedSections[secKey] ?? sIdx === 0;

                const topGroups: string[] = [];
                for (const f of sec.fields) {
                  const g = f.group_path?.[0] ?? 'General';
                  if (!topGroups.includes(g)) topGroups.push(g);
                }
                const hasMultipleGroups = topGroups.length > 1;
                const safeGroupIdx = Math.min(
                  sectionGroupIdx[secKey] ?? 0,
                  Math.max(0, topGroups.length - 1),
                );
                const activeTopGroup = topGroups[safeGroupIdx] ?? 'General';
                const visibleFields = hasMultipleGroups
                  ? sec.fields.filter((f) => (f.group_path?.[0] ?? 'General') === activeTopGroup)
                  : sec.fields;

                // Bucket visibleFields into ungrouped ('') and named sub-groups (e.g. 'SITE PHOTOS', 'FM DOC')
                const buckets: { key: string; fields: typeof visibleFields }[] = [];
                const bucketMap = new Map<string, typeof visibleFields>();
                for (const f of visibleFields) {
                  const displayPath = hasMultipleGroups
                    ? (f.group_path ?? []).slice(1)
                    : (f.group_path ?? []);
                  const subKey = displayPath.join(' › ');
                  if (!bucketMap.has(subKey)) {
                    const arr: typeof visibleFields = [];
                    bucketMap.set(subKey, arr);
                    buckets.push({ key: subKey, fields: arr });
                  }
                  bucketMap.get(subKey)!.push(f);
                }
                const namedBucketCount = buckets.filter((b) => b.key !== '').length;

                const renderFieldRow = (
                  f: (typeof visibleFields)[number],
                  idx: number,
                  isLast: boolean,
                ) => {
                  const images = (f.docs ?? []).filter((d) => d.kind === 'image');
                  const files = (f.docs ?? []).filter((d) => d.kind !== 'image');
                  const isSimpleRow = !f.docs?.length && f.value.length <= 28;
                  return (
                    <View
                      key={`${f.label}-${idx}`}
                      className="py-3"
                      style={
                        !isLast
                          ? { borderBottomWidth: 1, borderBottomColor: palette.border }
                          : undefined
                      }
                    >
                      {isSimpleRow ? (
                        <View className="flex-row items-center justify-between gap-4">
                          <Text
                            style={{ color: palette.textMuted }}
                            className="flex-1 font-madefor text-[13px]"
                          >
                            {f.label}
                          </Text>
                          <Text
                            style={{ color: palette.text }}
                            className="text-right font-sora-semibold text-[14px]"
                          >
                            {f.value}
                          </Text>
                        </View>
                      ) : (
                        <View>
                          <View className="flex-row items-center justify-between gap-2">
                            <Text
                              style={{ color: palette.textMuted }}
                              className="flex-1 font-madefor text-[13px]"
                            >
                              {f.label}
                            </Text>
                            {f.docs?.length ? (
                              <Text
                                className="font-madefor-medium text-[11px]"
                                style={{ color: palette.textMuted }}
                              >
                                {`${f.docs.length} ${f.docs.length === 1 ? 'file' : 'files'}`}
                              </Text>
                            ) : null}
                          </View>
                          {f.docs?.length ? (
                            <View className="mt-2.5 gap-2.5">
                              {images.length > 0 ? (
                                <View className="flex-row flex-wrap gap-2">
                                  {images.map((img, imgIdx) => (
                                    <Pressable
                                      key={img.id}
                                      accessibilityRole="imagebutton"
                                      accessibilityLabel={`View ${img.name}`}
                                      onPress={() => openChecklistGallery(images, imgIdx)}
                                      className="h-[100px] w-[31%] overflow-hidden rounded-2xl active:opacity-80"
                                      style={{ backgroundColor: palette.surfaceMuted }}
                                    >
                                      <Image
                                        source={{ uri: img.url }}
                                        contentFit="cover"
                                        transition={150}
                                        style={{ width: '100%', height: '100%' }}
                                      />
                                      <View
                                        className="absolute bottom-0 left-0 right-0 px-2 py-1"
                                        style={{ backgroundColor: 'rgba(0,0,0,0.58)' }}
                                      >
                                        <Text
                                          numberOfLines={1}
                                          className="font-madefor-medium text-[10px] text-white"
                                        >
                                          {img.name}
                                        </Text>
                                      </View>
                                    </Pressable>
                                  ))}
                                </View>
                              ) : null}
                              {files.length > 0 ? (
                                <View className="gap-2">
                                  {files.map((doc) => (
                                    <DocumentRow key={doc.id} document={doc} />
                                  ))}
                                </View>
                              ) : null}
                            </View>
                          ) : (
                            <Text
                              style={{ color: palette.text }}
                              className="mt-1.5 font-sora-medium text-[14px] leading-[20px]"
                            >
                              {f.value}
                            </Text>
                          )}
                        </View>
                      )}
                    </View>
                  );
                };

                return (
                  <View
                    key={sec.title}
                    className="overflow-hidden rounded-2xl"
                    style={{
                      backgroundColor: palette.surface,
                      borderWidth: 1,
                      borderColor: palette.border,
                    }}
                  >
                    {/* Sleek top-level section accordion header (> / v) */}
                    <Pressable
                      onPress={() => toggleSection(secKey, sIdx === 0)}
                      className="flex-row items-center justify-between gap-2.5 px-3 py-2.5 active:opacity-80"
                      style={
                        isSecOpen
                          ? { borderBottomWidth: 1, borderBottomColor: palette.border }
                          : undefined
                      }
                    >
                      <View className="flex-1 flex-row items-center gap-2.5">
                        <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                          <Path
                            d={isSecOpen ? 'M6 9l6 6 6-6' : icons.chevronRight}
                            stroke={isSecOpen ? colors.secondary : palette.textMuted}
                            strokeWidth={2.3}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                        <Text
                          className="flex-1 font-sora-semibold text-[13.5px]"
                          style={{ color: palette.text }}
                          numberOfLines={1}
                        >
                          {sec.title}
                        </Text>
                      </View>
                      <View
                        className="rounded-full px-2 py-0.5"
                        style={{ backgroundColor: palette.surfaceMuted }}
                      >
                        <Text
                          className="font-madefor-semibold text-[11px]"
                          style={{ color: isSecOpen ? colors.secondary : palette.textMuted }}
                        >
                          {sec.fields.length}
                        </Text>
                      </View>
                    </Pressable>

                    {isSecOpen ? (
                      <View>
                        {/* Edge-to-end horizontal scrollable bar for top-level sub-tabs */}
                        {hasMultipleGroups ? (
                          <View
                            style={{
                              backgroundColor: isDark
                                ? 'rgba(255,255,255,0.03)'
                                : palette.surfaceMuted,
                              borderBottomWidth: 1,
                              borderBottomColor: palette.border,
                            }}
                          >
                            <ScrollView
                              horizontal
                              showsHorizontalScrollIndicator
                              persistentScrollbar
                              contentContainerStyle={{
                                gap: 6,
                                paddingHorizontal: 10,
                                paddingTop: 8,
                                paddingBottom: 8,
                              }}
                            >
                              {topGroups.map((grp, gIdx) => {
                                const isActive = gIdx === safeGroupIdx;
                                return (
                                  <Pressable
                                    key={grp}
                                    onPress={() =>
                                      setSectionGroupIdx((prev) => ({
                                        ...prev,
                                        [secKey]: gIdx,
                                      }))
                                    }
                                    className="rounded-lg px-2.5 py-1 active:opacity-80"
                                    style={{
                                      backgroundColor: isActive
                                        ? colors.secondary
                                        : palette.surface,
                                      borderWidth: 1,
                                      borderColor: isActive ? colors.secondary : palette.border,
                                    }}
                                  >
                                    <Text
                                      className="font-madefor-semibold text-[11.5px]"
                                      style={{ color: isActive ? '#FFFFFF' : palette.text }}
                                    >
                                      {grp}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </ScrollView>
                          </View>
                        ) : null}

                        {/* Edge-to-edge nested collapsible sub-groups & ungrouped rows */}
                        <View>
                          {buckets.map((bucket, bIdx) => {
                            const isLastBucket = bIdx === buckets.length - 1;
                            if (!bucket.key) {
                              return (
                                <View
                                  key="__ungrouped"
                                  className="px-3"
                                  style={
                                    !isLastBucket
                                      ? { borderBottomWidth: 1, borderBottomColor: palette.border }
                                      : undefined
                                  }
                                >
                                  {bucket.fields.map((f, idx) =>
                                    renderFieldRow(f, idx, idx === bucket.fields.length - 1),
                                  )}
                                </View>
                              );
                            }

                            const subGroupStateKey = `${secKey}::${activeTopGroup}::${bucket.key}`;
                            const defaultSubOpen = namedBucketCount === 1;
                            const isSubOpen =
                              expandedSubGroups[subGroupStateKey] ?? defaultSubOpen;

                            return (
                              <View
                                key={bucket.key}
                                style={
                                  !isLastBucket
                                    ? { borderBottomWidth: 1, borderBottomColor: palette.border }
                                    : undefined
                                }
                              >
                                <Pressable
                                  onPress={() =>
                                    toggleSubGroup(subGroupStateKey, defaultSubOpen)
                                  }
                                  className="flex-row items-center justify-between gap-2 px-3 py-2.5 active:opacity-80"
                                  style={{
                                    backgroundColor: isSubOpen
                                      ? isDark
                                        ? 'rgba(255,255,255,0.025)'
                                        : palette.surfaceMuted
                                      : undefined,
                                    ...(isSubOpen
                                      ? {
                                          borderBottomWidth: 1,
                                          borderBottomColor: palette.border,
                                        }
                                      : {}),
                                  }}
                                >
                                  <View className="flex-1 flex-row items-center gap-2">
                                    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
                                      <Path
                                        d={isSubOpen ? 'M6 9l6 6 6-6' : icons.chevronRight}
                                        stroke={
                                          isSubOpen ? colors.secondary : palette.textMuted
                                        }
                                        strokeWidth={2.2}
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    </Svg>
                                    <Text
                                      className="flex-1 font-sora-semibold text-[12.5px]"
                                      style={{ color: palette.text }}
                                      numberOfLines={1}
                                    >
                                      {bucket.key}
                                    </Text>
                                  </View>
                                  <Text
                                    className="font-madefor-medium text-[11px]"
                                    style={{ color: isSubOpen ? colors.secondary : palette.textMuted }}
                                  >
                                    {bucket.fields.length}
                                  </Text>
                                </Pressable>

                                {isSubOpen ? (
                                  <View
                                    className="pl-3.5 pr-3"
                                    style={{
                                      borderLeftWidth: 2,
                                      borderLeftColor: colors.secondary,
                                      marginLeft: 12,
                                    }}
                                  >
                                    {bucket.fields.map((f, idx) =>
                                      renderFieldRow(f, idx, idx === bucket.fields.length - 1),
                                    )}
                                  </View>
                                ) : null}
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      <UniversalImageViewer
        visible={viewerIndex !== null}
        images={viewerImages}
        initialIndex={viewerIndex ?? 0}
        allowDownload={false}
        onClose={() => setViewerIndex(null)}
      />
    </View>
  );
}

export function ClientApprovalDetailsBody({
  approval,
  project,
}: {
  approval: ClientApprovalSummary;
  project: ProjectTrackerData['project'];
}) {
  const { palette, isDark } = useTheme();
  const reachedDay = approval.stage_reached_at ? formatDay(approval.stage_reached_at) : null;
  const hasAnyDocs = approval.ppt_documents.length > 0 || approval.quote_documents.length > 0;

  return (
    <View className="gap-5">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{
            backgroundColor: approval.approved
              ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
              : isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7',
          }}
        >
          <Icon
            d={approval.approved ? trackerIcons.check : trackerIcons.clock}
            color={approval.approved ? (isDark ? '#6EE7B7' : '#3B6E4C') : (isDark ? '#FBBF24' : '#B45309')}
            size={22}
          />
        </View>
        <Text style={{ color: palette.text }} className="text-center font-sora-semibold text-[26px] tracking-[-0.7px]">
          {approval.approved ? 'Designs approved' : 'Ready for review'}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px]" style={{ color: palette.textMuted }}>
          {approval.approved
            ? 'Your approved presentation and quotation are below.'
            : 'Review the presentation and quotation shared by your design team.'}
        </Text>

        <View className="mt-4 items-center">
          <View className="flex-row items-center gap-2">
            <Icon d={icons.armchair} color={colors.secondary} size={16} />
            <Text style={{ color: palette.text }} numberOfLines={1} className="font-sora-semibold text-[16px]">
              {project.name}
            </Text>
          </View>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            {[project.lead_code, reachedDay ? `Shared on ${reachedDay}` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      <PackSections
        compactTop
        sections={[
          {
            title: 'Presentation (PPT)',
            subtitle: 'Design presentation shared by your team',
            docs: approval.ppt_documents,
          },
          {
            title: 'Quotation',
            subtitle: 'Itemised quotation & pricing',
            docs: approval.quote_documents,
          },
        ]}
        emptyTitle="No approval documents yet"
        emptySubtitle="No presentation or quotation documents have been shared yet."
      />
    </View>
  );
}

const SELECTION_ICONS = {
  carcass: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  shutter: 'M4 3h16v18H4zM12 3v18M9 12h.01M15 12h.01',
  hardware: 'M8 7h8a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H8M8 7v10M5 9v6',
  presentation: 'M3 4h18M5 4v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V4M12 16v4M8 20h8M9 11l2-2 2 2 3-3',
  remark: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
} as const;

const SELECTION_ROWS: {
  key: 'carcass' | 'shutter' | 'hardware';
  label: string;
  tint: string;
  bg: string;
}[] = [
  { key: 'carcass', label: 'Carcass', tint: '#8A5A3B', bg: '#F4ECE6' },
  { key: 'shutter', label: 'Shutter', tint: '#1E4E8C', bg: '#E6EEF9' },
  { key: 'hardware', label: 'Hardware', tint: '#3B6E4C', bg: '#E5F2E8' },
];

/** Merged "Client Docs & Approval" stage: presentation files, then each unit's selections. */
export function ClientDocsDetailsBody({
  docs,
  project,
}: {
  docs: ClientDocsSummary;
  project: ProjectTrackerData['project'];
}) {
  const { palette } = useTheme();
  const multiple = docs.instances.length > 1;
  const headline = reviewHeadline(docs.review, docs.approved);

  return (
    <View className="gap-1">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: headline.bg }}
        >
          <Icon d={headline.icon} color={headline.tint} size={22} />
        </View>
        <Text style={{ color: palette.text }} className="text-center font-sora-semibold text-[26px] tracking-[-0.7px]">
          {headline.title}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px] leading-[20px]" style={{ color: palette.textMuted }}>
          {headline.text}
        </Text>
      </View>

      {docs.review ? <ChangeRequestCard review={docs.review} /> : null}

      <View className="mb-3.5 mt-8 flex-row items-center justify-between px-1">
        <Text
          accessibilityRole="header"
          className="font-madefor-medium text-[12px] uppercase tracking-[1px]"
          style={{ color: muted }}
        >
          Presentation file
        </Text>
        {docs.presentation_changes_required ? <ReviewTag tone="changes" /> : null}
      </View>
      {docs.presentation_documents.length > 0 ? (
        <View className="gap-2.5">
          {docs.presentation_documents.map((doc) => (
            <DocumentRow key={doc.id} document={doc} tag={doc.revised ? 'revised' : undefined} />
          ))}
        </View>
      ) : (
        <EmptyNote
          icon={SELECTION_ICONS.presentation}
          text="Your presentation will appear here once your designer shares it."
        />
      )}

      <SectionHeading>{multiple ? `Design selections · ${docs.instances.length} units` : 'Design selections'}</SectionHeading>
      {docs.instances.length > 0 ? (
        <View className="gap-3.5">
          {docs.instances.map((instance, index) => (
            <InstanceSelectionCard
              key={instance.id ?? `lead-${index}`}
              instance={instance}
              index={index}
              showTitle={multiple}
            />
          ))}
        </View>
      ) : (
        <EmptyNote
          icon={SELECTION_ICONS.carcass}
          text="Carcass, shutter and hardware selections will appear here once confirmed."
        />
      )}
    </View>
  );
}

function EmptyNote({ icon, text }: { icon: string; text: string }) {
  const { palette } = useTheme();
  return (
    <View
      style={{ backgroundColor: palette.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: palette.border }}
      className="flex-row items-center gap-3 rounded-[20px] px-4 py-4"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: palette.surfaceMuted }}>
        <Icon d={icon} color={palette.textMuted} size={16} />
      </View>
      <Text className="flex-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
        {text}
      </Text>
    </View>
  );
}

function InstanceSelectionCard({
  instance,
  index,
  showTitle,
}: {
  instance: InstanceDesignSelections;
  index: number;
  showTitle: boolean;
}) {
  const { palette, isDark } = useTheme();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const filled = SELECTION_ROWS.filter((row) => instance[row.key]?.options.length).length;
  const complete = filled === SELECTION_ROWS.length;

  return (
    <View
      className="overflow-hidden rounded-[22px]"
      style={[cardShadow, { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }]}
    >
      {showTitle ? (
        <View
          style={{ borderBottomWidth: 1, borderBottomColor: palette.border }}
          className="flex-row items-center gap-3 px-4 py-3.5"
        >
          <View
            className="h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: palette.primary }}
          >
            <Text style={{ color: isDark ? '#171210' : '#FFFFFF' }} className="font-sora-semibold text-[12px]">{index + 1}</Text>
          </View>
          <Text style={{ color: palette.text }} numberOfLines={1} className="flex-1 font-sora-semibold text-[15px]">
            {instance.title}
          </Text>
          <View
            className="rounded-full px-2.5 py-1"
            style={{
              backgroundColor: complete
                ? isDark ? 'rgba(59,110,76,0.25)' : '#E5F2E8'
                : isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7',
            }}
          >
            <Text
              className="font-madefor-semibold text-[11px]"
              style={{
                color: complete
                  ? isDark ? '#6EE7B7' : '#3B6E4C'
                  : isDark ? '#FBBF24' : '#B45309',
              }}
            >
              {complete ? 'Finalised' : `${filled}/${SELECTION_ROWS.length} selected`}
            </Text>
          </View>
        </View>
      ) : null}

      <View className="px-4 py-1">
        {SELECTION_ROWS.map((row, rowIndex) => (
          <SelectionRow
            key={row.key}
            label={row.label}
            tint={row.tint}
            bg={row.bg}
            icon={SELECTION_ICONS[row.key]}
            group={instance[row.key]}
            last={rowIndex === SELECTION_ROWS.length - 1}
            open={openKey === row.key}
            onToggle={() => setOpenKey((prev) => (prev === row.key ? null : row.key))}
          />
        ))}
      </View>
    </View>
  );
}

export function SiteReadinessDetailsBody({
  readiness,
  project,
  leadId,
}: {
  readiness: SiteReadinessSummary;
  project: ProjectTrackerData['project'];
  leadId?: number;
}) {
  const { palette, isDark } = useTheme();
  const [draftItems, setDraftItems] = useState(readiness.items);
  const saveMutation = useSaveSiteReadiness(leadId ?? project.lead_id);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    setDraftItems(readiness.items);
  }, [readiness.items]);

  const total = readiness.items.length;
  const readyCount = readiness.items.filter((i) => i.value === true).length;
  const notReadyCount = readiness.items.filter((i) => i.value === false).length;
  const pendingCount = total - readyCount - notReadyCount;
  const readyPct = total > 0 ? Math.round((readyCount / total) * 100) : 0;

  const setItemValue = (key: string, value: boolean) => {
    setSaveMessage(null);
    setDraftItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, value } : item)),
    );
  };

  const setItemRemark = (key: string, remark: string) => {
    setSaveMessage(null);
    setDraftItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, remark } : item)),
    );
  };

  const handleSave = () => {
    setSaveMessage(null);
    saveMutation.mutate(
      draftItems.map((i) => ({
        key: i.key,
        value: i.value,
        remark: i.remark,
      })),
      {
        onSuccess: () => setSaveMessage('Changes saved'),
        onError: (err: any) =>
          setSaveMessage(
            err?.response?.data?.message ||
              err?.message ||
              'Failed to save changes. Please try again.',
          ),
      },
    );
  };

  return (
    <View className="gap-5">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{
            backgroundColor: readiness.completed
              ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
              : isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7',
          }}
        >
          <Icon
            d={readiness.completed ? trackerIcons.check : trackerIcons.clock}
            color={readiness.completed ? (isDark ? '#6EE7B7' : '#3B6E4C') : (isDark ? '#FBBF24' : '#B45309')}
            size={22}
          />
        </View>
        <Text style={{ color: palette.text }} className="text-center font-sora-semibold text-[26px] tracking-[-0.7px]">
          {readiness.completed ? 'Site readiness complete' : 'Site readiness checklist'}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px]" style={{ color: palette.textMuted }}>
          {project.name} · {project.lead_code}
        </Text>
      </View>

      {total > 0 ? (
        <Card className="p-4">
          <View className="flex-row items-center justify-between">
            <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">Readiness progress</Text>
            <Text className="font-sora-semibold text-[15px] text-secondary">{readyPct}%</Text>
          </View>
          <View style={{ backgroundColor: palette.surfaceMuted }} className="mt-2.5 h-2 overflow-hidden rounded-full">
            <View
              className="h-full rounded-full"
              style={{
                width: `${readyPct}%`,
                backgroundColor: readiness.completed ? (isDark ? '#6EE7B7' : '#3B6E4C') : colors.secondary,
              }}
            />
          </View>
          <View className="mt-3.5 flex-row gap-2">
            <View style={{ backgroundColor: palette.surfaceMuted }} className="flex-1 rounded-2xl px-3 py-2.5">
              <Text style={{ color: palette.textMuted }} className="font-madefor text-[11px] uppercase tracking-[0.6px]">
                Ready
              </Text>
              <Text className="mt-0.5 font-sora-semibold text-[17px]" style={{ color: isDark ? '#6EE7B7' : '#3B6E4C' }}>
                {readyCount}
              </Text>
            </View>
            <View style={{ backgroundColor: palette.surfaceMuted }} className="flex-1 rounded-2xl px-3 py-2.5">
              <Text style={{ color: palette.textMuted }} className="font-madefor text-[11px] uppercase tracking-[0.6px]">
                Not ready
              </Text>
              <Text className="mt-0.5 font-sora-semibold text-[17px]" style={{ color: isDark ? '#F87171' : '#B91C1C' }}>
                {notReadyCount}
              </Text>
            </View>
            <View style={{ backgroundColor: palette.surfaceMuted }} className="flex-1 rounded-2xl px-3 py-2.5">
              <Text style={{ color: palette.textMuted }} className="font-madefor text-[11px] uppercase tracking-[0.6px]">
                Pending
              </Text>
              <Text style={{ color: palette.text }} className="mt-0.5 font-sora-semibold text-[17px]">
                {pendingCount}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      <View>
        <SectionHeading>Checklist items</SectionHeading>
        <Card className="overflow-hidden">
          {total === 0 ? (
            <View className="p-5">
              <Text className="font-madefor text-[14px]" style={{ color: palette.textMuted }}>
                No checklist items configured.
              </Text>
            </View>
          ) : (
            draftItems.map((item, idx) => {
              const isYes = item.value === true;
              const isNo = item.value === false;
              const badgeBg = isYes
                ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
                : isNo
                  ? isDark ? 'rgba(239,68,68,0.2)' : '#FEE2E2'
                  : palette.surfaceMuted;
              const badgeText = isYes
                ? isDark ? '#6EE7B7' : '#3B6E4C'
                : isNo
                  ? isDark ? '#F87171' : '#B91C1C'
                  : palette.textMuted;
              return (
                <View
                  key={item.key}
                  style={idx < total - 1 ? { borderBottomWidth: 1, borderBottomColor: palette.border } : undefined}
                  className="px-4 py-3.5"
                >
                  <View className="flex-row items-center gap-3">
                    <View
                      className="h-8 w-8 items-center justify-center rounded-full"
                      style={{ backgroundColor: badgeBg }}
                    >
                      {isYes ? (
                        <Icon d={trackerIcons.check} color={badgeText} size={15} />
                      ) : isNo ? (
                        <Icon d="M18 6 6 18M6 6l12 12" color={badgeText} size={14} />
                      ) : (
                        <Text
                          className="font-madefor-semibold text-[11px]"
                          style={{ color: badgeText }}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </Text>
                      )}
                    </View>
                    <Text style={{ color: palette.text }} className="flex-1 font-madefor-medium text-[14px] leading-5">
                      {item.label}
                    </Text>
                    <View className="flex-row items-center gap-1.5">
                      <Pressable
                        onPress={() => setItemValue(item.key, true)}
                        className="rounded-full px-3 py-1"
                        style={{
                          backgroundColor: isYes
                            ? isDark ? '#3B6E4C' : '#16A34A'
                            : palette.surfaceMuted,
                        }}
                      >
                        <Text
                          className="font-madefor-semibold text-[12px]"
                          style={{ color: isYes ? '#FFFFFF' : palette.textMuted }}
                        >
                          Yes
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setItemValue(item.key, false)}
                        className="rounded-full px-3 py-1"
                        style={{
                          backgroundColor: isNo
                            ? isDark ? '#B91C1C' : '#DC2626'
                            : palette.surfaceMuted,
                        }}
                      >
                        <Text
                          className="font-madefor-semibold text-[12px]"
                          style={{ color: isNo ? '#FFFFFF' : palette.textMuted }}
                        >
                          No
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                  <View className="mt-2.5 ml-11">
                    <TextInput
                      value={item.remark ?? ''}
                      onChangeText={(text) => setItemRemark(item.key, text)}
                      placeholder="Add optional remark..."
                      placeholderTextColor={palette.textMuted}
                      multiline
                      style={{
                        backgroundColor: palette.surfaceMuted,
                        color: palette.text,
                        borderRadius: 12,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        fontSize: 12,
                      }}
                    />
                  </View>
                </View>
              );
            })
          )}
        </Card>
        {total > 0 ? (
          <View className="mt-4 gap-2">
            <Pressable
              onPress={handleSave}
              disabled={saveMutation.isPending}
              className="items-center justify-center rounded-2xl py-3.5"
              style={{
                backgroundColor: colors.secondary,
                opacity: saveMutation.isPending ? 0.65 : 1,
              }}
            >
              <Text className="font-sora-semibold text-[15px] text-white">
                {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Text>
            </Pressable>
            {saveMessage ? (
              <Text
                className="text-center font-madefor text-[12px]"
                style={{ color: saveMutation.isError ? '#DC2626' : palette.textMuted }}
              >
                {saveMessage}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {readiness.documents?.length ? (
        <PackSections
          compactTop
          sections={[
            {
              title: 'Site photos',
              subtitle: 'Current site photos uploaded during site readiness',
              docs: readiness.documents,
            },
          ]}
          emptyTitle=""
          emptySubtitle=""
        />
      ) : null}
    </View>
  );
}

function SelectionRow({
  label,
  tint,
  bg,
  icon,
  group,
  last,
  open,
  onToggle,
}: {
  label: string;
  tint: string;
  bg: string;
  icon: string;
  group: DesignSelectionGroup | null;
  last: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { palette } = useTheme();
  const options = group?.options ?? [];

  return (
    <View
      style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: palette.border }}
      className="py-3.5"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        className="flex-row items-center gap-3 active:opacity-75"
      >
        <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: bg }}>
          <Icon d={icon} color={tint} size={17} />
        </View>
        <View className="flex-1 flex-row items-center justify-between gap-2">
          <Text
            className="font-madefor-medium text-[11px] uppercase tracking-[0.8px]"
            style={{ color: palette.textMuted }}
          >
            {label}
          </Text>
          <View className="flex-row items-center gap-2">
            {group?.changes_required ? (
              <ReviewTag tone="changes" />
            ) : group?.revised ? (
              <ReviewTag tone="revised" />
            ) : null}
            <Icon
              d={open ? 'M18 15l-6-6-6 6' : 'M6 9l6 6 6-6'}
              color={palette.textMuted}
              size={15}
            />
          </View>
        </View>
      </Pressable>

      {open ? (
        <View className="mt-2 pl-12">
          {options.length > 0 ? (
            <View className="flex-row flex-wrap gap-1.5">
              {options.map((option) => (
                <View key={option} className="rounded-full px-2.5 py-1" style={{ backgroundColor: palette.surfaceMuted }}>
                  <Text style={{ color: palette.text }} className="font-madefor-semibold text-[12.5px]">{option}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text className="font-madefor text-[13px] italic" style={{ color: palette.textMuted }}>
              To be confirmed
            </Text>
          )}
          {group?.remark ? (
            <View className="mt-2 flex-row gap-2 rounded-xl px-3 py-2.5" style={{ backgroundColor: '#FBF8F5' }}>
              <View className="pt-0.5">
                <Icon d={SELECTION_ICONS.remark} color={muted} size={13} />
              </View>
              <Text className="flex-1 font-madefor text-[12.5px] leading-[18px]" style={{ color: body }}>
                {group.remark}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function DispatchPlanningDetailsBody({
  leadId,
  planning,
  project,
  canEdit = true,
}: {
  leadId?: number;
  planning: DispatchPlanningSummary;
  project: ProjectTrackerData['project'];
  canEdit?: boolean;
}) {
  const { palette, isDark } = useTheme();
  const submitMutation = useSubmitDispatchPlanning(leadId);
  const isFilled = Boolean(
    planning.required_date_for_dispatch &&
      planning.onsite_contact_person_name &&
      planning.onsite_contact_person_number,
  );
  const [editing, setEditing] = useState(canEdit && !isFilled);
  const isEditing = canEdit && editing;
  const [selectedDate, setSelectedDate] = useState<string>(
    planning.required_date_for_dispatch ? planning.required_date_for_dispatch.slice(0, 10) : '',
  );
  const [materialLift, setMaterialLift] = useState<boolean | null>(
    planning.material_lift_availability,
  );
  const [materialLiftSize, setMaterialLiftSize] = useState(planning.material_lift_size ?? '');
  const [vehicleApproachable, setVehicleApproachable] = useState<boolean | null>(
    planning.vehicle_approachability_for_dispatch ?? null,
  );
  const [contactName, setContactName] = useState(planning.onsite_contact_person_name ?? '');
  const [contactNumber, setContactNumber] = useState(planning.onsite_contact_person_number ?? '');
  const [altContactName, setAltContactName] = useState(planning.alt_onsite_contact_person_name ?? '');
  const [altContactNumber, setAltContactNumber] = useState(
    planning.alt_onsite_contact_person_number ?? '',
  );
  const [remark, setRemark] = useState(planning.dispatch_planning_remark ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const dateOptions = (() => {
    const out: { iso: string; weekday: string; day: string; month: string; disabled: boolean }[] = [];
    const base = new Date();
    for (let i = 2; i <= 31; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      out.push({
        iso: `${yyyy}-${mm}-${dd}`,
        weekday: format(d, 'EEE'),
        day: format(d, 'd'),
        month: format(d, 'MMM'),
        disabled: d.getDay() === 0,
      });
    }
    return out;
  })();

  const requiredDay = formatDay(planning.required_date_for_dispatch);
  const hasPrimaryContact = Boolean(
    planning.onsite_contact_person_name || planning.onsite_contact_person_number,
  );
  const hasAltContact = Boolean(
    planning.alt_onsite_contact_person_name || planning.alt_onsite_contact_person_number,
  );

  const getLivePhoneError = (raw: string, label: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return null;
    if (!/^[6-9]/.test(digits)) {
      return `Please enter a valid ${label} starting with 6, 7, 8, or 9.`;
    }
    if (digits.length === 10) {
      const res = validateIndianMobile(digits, label);
      return res.valid ? null : res.message;
    }
    return null;
  };
  const primaryPhoneLiveError = getLivePhoneError(contactNumber, 'primary contact number');
  const altPhoneLiveError = getLivePhoneError(altContactNumber, 'alternate contact number');

  const handleSubmit = () => {
    setFormError(null);
    setSavedNotice(false);
    if (!leadId) return;
    if (!selectedDate) {
      setFormError('Please select a preferred dispatch date.');
      return;
    }
    const cleanName = contactName.trim();
    if (!cleanName) {
      setFormError('Primary contact person name is required.');
      return;
    }
    const primaryPhoneCheck = validateIndianMobile(contactNumber, 'primary contact number');
    if (!primaryPhoneCheck.valid) {
      setFormError(primaryPhoneCheck.message);
      return;
    }
    const cleanPhone = primaryPhoneCheck.clean;
    const rawAltPhone = altContactNumber.replace(/\D/g, '');
    let cleanAltPhone = '';
    if (rawAltPhone) {
      const altPhoneCheck = validateIndianMobile(rawAltPhone, 'alternate contact number');
      if (!altPhoneCheck.valid) {
        setFormError(altPhoneCheck.message);
        return;
      }
      cleanAltPhone = altPhoneCheck.clean;
    }
    const cleanLiftSize = materialLiftSize.trim();
    if (materialLift === true && !cleanLiftSize) {
      setFormError('Please enter the material lift size.');
      return;
    }

    submitMutation.mutate(
      {
        required_date_for_dispatch: selectedDate,
        material_lift_availability: materialLift,
        material_lift_size: materialLift === true ? cleanLiftSize : null,
        vehicle_approachability_for_dispatch: vehicleApproachable,
        onsite_contact_person_name: cleanName,
        onsite_contact_person_number: cleanPhone,
        alt_onsite_contact_person_name: altContactName.trim() || null,
        alt_onsite_contact_person_number: cleanAltPhone || null,
        dispatch_planning_remark: remark.trim() || null,
      },
      {
        onSuccess: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setSavedNotice(true);
          setEditing(false);
        },
        onError: (err) => {
          const msg =
            (err as { response?: { data?: { message?: string } }; message?: string })?.response
              ?.data?.message ||
            (err as Error)?.message ||
            'Could not save details. Please try again.';
          setFormError(msg);
        },
      },
    );
  };

  return (
    <View className="gap-5">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{
            backgroundColor: isFilled
              ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
              : isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7',
          }}
        >
          <Icon
            d={isFilled ? trackerIcons.check : trackerIcons.clock}
            color={isFilled ? (isDark ? '#6EE7B7' : '#3B6E4C') : (isDark ? '#FBBF24' : '#B45309')}
            size={22}
          />
        </View>
        <Text style={{ color: palette.text }} className="text-center font-sora-semibold text-[26px] tracking-[-0.7px]">
          Dispatch Planning
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px]" style={{ color: palette.textMuted }}>
          {project.name} · {project.lead_code}
        </Text>
      </View>

      {savedNotice ? (
        <View
          style={{
            backgroundColor: isDark ? 'rgba(34,197,94,0.16)' : '#F0FDF4',
            borderWidth: 1,
            borderColor: isDark ? 'rgba(74,222,128,0.3)' : 'rgba(21,128,61,0.25)',
          }}
          className="rounded-[18px] px-4 py-3"
        >
          <Text
            className="font-sora-semibold text-[13px]"
            style={{ color: isDark ? '#4ADE80' : '#15803D' }}
          >
            Dispatch Planning details saved successfully.
          </Text>
        </View>
      ) : null}

      {isEditing ? (
        <Card className="gap-4 p-4">
          <View>
            <Text
              className="mb-2 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Required dispatch date *
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {dateOptions.map((opt) => {
                const active = !opt.disabled && selectedDate === opt.iso;
                return (
                  <Pressable
                    key={opt.iso}
                    disabled={opt.disabled}
                    onPress={() => {
                      if (!opt.disabled) setSelectedDate(opt.iso);
                    }}
                    className="h-[74px] w-[58px] items-center justify-center rounded-[18px] border-[1.5px]"
                    style={{
                      borderColor: active ? colors.secondary : palette.border,
                      backgroundColor: active
                        ? colors.secondary
                        : opt.disabled
                          ? palette.surface
                          : palette.surfaceMuted,
                      opacity: opt.disabled ? 0.38 : 1,
                    }}
                  >
                    <Text
                      className="font-madefor text-[11px]"
                      style={{ color: active ? 'rgba(255,255,255,0.85)' : palette.textMuted }}
                    >
                      {opt.weekday}
                    </Text>
                    <Text
                      className="font-sora-semibold text-[16px]"
                      style={{
                        color: active ? '#FFFFFF' : opt.disabled ? palette.textMuted : palette.text,
                        textDecorationLine: opt.disabled ? 'line-through' : 'none',
                      }}
                    >
                      {opt.day}
                    </Text>
                    <Text
                      className="font-madefor text-[10px]"
                      style={{ color: active ? 'rgba(255,255,255,0.85)' : palette.textMuted }}
                    >
                      {opt.month}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text className="mt-1.5 font-madefor text-[11px]" style={{ color: palette.textMuted }}>
              Earliest selectable date is 2 days from today (Sundays excluded).
            </Text>
          </View>

          <View>
            <Text
              className="mb-2 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Material lift available?
            </Text>
            <View className="flex-row gap-2.5">
              {[
                { label: 'Yes, available', value: true },
                { label: 'No lift', value: false },
              ].map((opt) => {
                const active = materialLift === opt.value;
                return (
                  <Pressable
                    key={opt.label}
                    onPress={() => {
                      setMaterialLift(opt.value);
                      if (!opt.value) setMaterialLiftSize('');
                    }}
                    className="flex-1 items-center rounded-[14px] border-[1.5px] py-3"
                    style={{
                      borderColor: active ? colors.secondary : palette.border,
                      backgroundColor: active
                        ? isDark ? 'rgba(226,88,39,0.18)' : 'rgba(226,88,39,0.1)'
                        : palette.surfaceMuted,
                    }}
                  >
                    <Text
                      className="font-madefor-semibold text-[13px]"
                      style={{ color: active ? colors.secondary : palette.text }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {materialLift === true ? (
            <View>
              <Text
                className="mb-1.5 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
                style={{ color: palette.textMuted }}
              >
                Material lift size *
              </Text>
              <TextInput
                value={materialLiftSize}
                onChangeText={setMaterialLiftSize}
                placeholder="e.g. 6 ft × 4 ft × 7 ft"
                placeholderTextColor={palette.textMuted}
                style={{
                  color: palette.text,
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  borderWidth: 1,
                }}
                className="rounded-[14px] px-3.5 py-3 font-madefor text-[14px]"
              />
            </View>
          ) : null}

          <View>
            <Text
              className="mb-2 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Vehicle approachability
            </Text>
            <View className="flex-row gap-2.5">
              {[
                { label: 'Yes', value: true },
                { label: 'No', value: false },
              ].map((opt) => {
                const active = vehicleApproachable === opt.value;
                return (
                  <Pressable
                    key={opt.label}
                    onPress={() => setVehicleApproachable(opt.value)}
                    className="flex-1 items-center rounded-[14px] border-[1.5px] py-3"
                    style={{
                      borderColor: active ? colors.secondary : palette.border,
                      backgroundColor: active
                        ? isDark ? 'rgba(226,88,39,0.18)' : 'rgba(226,88,39,0.1)'
                        : palette.surfaceMuted,
                    }}
                  >
                    <Text
                      className="font-madefor-semibold text-[13px]"
                      style={{ color: active ? colors.secondary : palette.text }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View>
            <Text
              className="mb-1.5 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Primary contact person *
            </Text>
            <TextInput
              value={contactName}
              onChangeText={setContactName}
              placeholder="Full name"
              placeholderTextColor={palette.textMuted}
              style={{
                color: palette.text,
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.border,
                borderWidth: 1,
              }}
              className="rounded-[14px] px-3.5 py-3 font-madefor text-[14px]"
            />
          </View>

          <View>
            <Text
              className="mb-1.5 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Primary contact number *
            </Text>
            <TextInput
              value={contactNumber}
              onChangeText={(t) => {
                setContactNumber(t.replace(/\D/g, '').slice(0, 10));
                if (formError) setFormError(null);
              }}
              placeholder="10-digit mobile number"
              placeholderTextColor={palette.textMuted}
              keyboardType="phone-pad"
              maxLength={10}
              style={{
                color: palette.text,
                backgroundColor: palette.surfaceMuted,
                borderColor: primaryPhoneLiveError ? '#DC2626' : palette.border,
                borderWidth: 1,
              }}
              className="rounded-[14px] px-3.5 py-3 font-madefor text-[14px]"
            />
            {primaryPhoneLiveError ? (
              <Text className="mt-1 font-madefor text-[12px] text-[#DC2626]">
                {primaryPhoneLiveError}
              </Text>
            ) : null}
          </View>

          <View>
            <Text
              className="mb-1.5 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Alternate contact person (optional)
            </Text>
            <TextInput
              value={altContactName}
              onChangeText={setAltContactName}
              placeholder="Full name"
              placeholderTextColor={palette.textMuted}
              style={{
                color: palette.text,
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.border,
                borderWidth: 1,
              }}
              className="rounded-[14px] px-3.5 py-3 font-madefor text-[14px]"
            />
          </View>

          <View>
            <Text
              className="mb-1.5 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Alternate contact number (optional)
            </Text>
            <TextInput
              value={altContactNumber}
              onChangeText={(t) => {
                setAltContactNumber(t.replace(/\D/g, '').slice(0, 10));
                if (formError) setFormError(null);
              }}
              placeholder="10-digit mobile number"
              placeholderTextColor={palette.textMuted}
              keyboardType="phone-pad"
              maxLength={10}
              style={{
                color: palette.text,
                backgroundColor: palette.surfaceMuted,
                borderColor: altPhoneLiveError ? '#DC2626' : palette.border,
                borderWidth: 1,
              }}
              className="rounded-[14px] px-3.5 py-3 font-madefor text-[14px]"
            />
            {altPhoneLiveError ? (
              <Text className="mt-1 font-madefor text-[12px] text-[#DC2626]">
                {altPhoneLiveError}
              </Text>
            ) : null}
          </View>

          <View>
            <Text
              className="mb-1.5 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
              style={{ color: palette.textMuted }}
            >
              Delivery instructions / remarks (optional)
            </Text>
            <TextInput
              value={remark}
              onChangeText={setRemark}
              placeholder="Building gate timing, parking info, etc."
              placeholderTextColor={palette.textMuted}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={{
                color: palette.text,
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.border,
                borderWidth: 1,
                minHeight: 88,
              }}
              className="rounded-[14px] px-3.5 py-3 font-madefor text-[14px]"
            />
          </View>

          {formError ? (
            <Text className="font-madefor text-[13px] text-[#DC2626]">{formError}</Text>
          ) : null}

          <View className="flex-row gap-2.5 pt-1">
            {isFilled ? (
              <Pressable
                onPress={() => {
                  setFormError(null);
                  setEditing(false);
                }}
                style={{ borderColor: palette.border, backgroundColor: palette.surface }}
                className="flex-1 items-center justify-center rounded-[14px] border py-3.5 active:opacity-75"
              >
                <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">
                  Cancel
                </Text>
              </Pressable>
            ) : null}
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={submitMutation.isPending}
              onPress={handleSubmit}
              className="flex-1 items-center justify-center rounded-[14px] bg-secondary py-3.5"
            >
              <Text className="font-sora-semibold text-[14px] text-white">
                {submitMutation.isPending
                  ? 'Saving...'
                  : isFilled
                    ? 'Update details'
                    : 'Save details'}
              </Text>
            </TouchableOpacity>
          </View>
        </Card>
      ) : (
        <>
          <View className="overflow-hidden rounded-[24px] bg-primary p-5" style={cardShadow}>
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-2 rounded-full bg-white/15 px-3 py-1">
                <View
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: colors.secondary }}
                />
                <Text className="font-madefor-semibold text-[11px] uppercase tracking-[0.8px] text-white">
                  Preferred Dispatch Date
                </Text>
              </View>
              <View className="rounded-full bg-[#22C55E]/25 px-2.5 py-1">
                <Text className="font-madefor-semibold text-[11px] text-[#86EFAC]">
                  Saved
                </Text>
              </View>
            </View>
            <Text className="mt-3.5 font-sora-semibold text-[24px] leading-[30px] text-white">
              {requiredDay ?? 'To be confirmed'}
            </Text>
            <Text className="mt-1 font-madefor text-[13px] text-white/70">
              Our dispatch team will coordinate with your on-site contact to confirm the final delivery slot.
            </Text>
          </View>

          <View>
            <SectionHeading>Site access & logistics</SectionHeading>
            <Card className="overflow-hidden">
              <View
                className="flex-row items-center justify-between gap-3 px-4 py-4"
                style={{ borderBottomWidth: 1, borderBottomColor: palette.border }}
              >
                <View className="flex-row flex-1 items-center gap-3">
                  <View
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{
                      backgroundColor:
                        planning.material_lift_availability === true
                          ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
                          : planning.material_lift_availability === false
                            ? isDark ? 'rgba(239,68,68,0.2)' : '#FEE2E2'
                            : palette.surfaceMuted,
                    }}
                  >
                    <Icon
                      d={trackerIcons.box}
                      color={
                        planning.material_lift_availability === true
                          ? isDark ? '#6EE7B7' : '#3B6E4C'
                          : planning.material_lift_availability === false
                            ? isDark ? '#F87171' : '#B91C1C'
                            : palette.textMuted
                      }
                      size={18}
                    />
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">
                      Material lift
                    </Text>
                    <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                      {planning.material_lift_availability === true && planning.material_lift_size
                        ? `Size: ${planning.material_lift_size}`
                        : planning.material_lift_availability === false
                          ? 'No lift available at site'
                          : 'Lift availability not specified'}
                    </Text>
                  </View>
                </View>
                <View
                  className="rounded-full px-3 py-1"
                  style={{
                    backgroundColor:
                      planning.material_lift_availability === true
                        ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
                        : planning.material_lift_availability === false
                          ? isDark ? 'rgba(239,68,68,0.2)' : '#FEE2E2'
                          : palette.surfaceMuted,
                  }}
                >
                  <Text
                    className="font-madefor-semibold text-[11px]"
                    style={{
                      color:
                        planning.material_lift_availability === true
                          ? isDark ? '#6EE7B7' : '#3B6E4C'
                          : planning.material_lift_availability === false
                            ? isDark ? '#F87171' : '#B91C1C'
                            : palette.textMuted,
                    }}
                  >
                    {planning.material_lift_availability === true
                      ? 'Available'
                      : planning.material_lift_availability === false
                        ? 'Not available'
                        : 'Pending'}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center justify-between gap-3 px-4 py-4">
                <View className="flex-row flex-1 items-center gap-3">
                  <View
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{
                      backgroundColor:
                        planning.vehicle_approachability_for_dispatch === true
                          ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
                          : planning.vehicle_approachability_for_dispatch === false
                            ? isDark ? 'rgba(239,68,68,0.2)' : '#FEE2E2'
                            : palette.surfaceMuted,
                    }}
                  >
                    <Icon
                      d={
                        planning.vehicle_approachability_for_dispatch === true
                          ? trackerIcons.check
                          : trackerIcons.clock
                      }
                      color={
                        planning.vehicle_approachability_for_dispatch === true
                          ? isDark ? '#6EE7B7' : '#3B6E4C'
                          : planning.vehicle_approachability_for_dispatch === false
                            ? isDark ? '#F87171' : '#B91C1C'
                            : palette.textMuted
                      }
                      size={18}
                    />
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">
                      Vehicle approachability
                    </Text>
                    <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                      {planning.vehicle_approachability_for_dispatch === true
                        ? 'Delivery vehicle can reach site'
                        : planning.vehicle_approachability_for_dispatch === false
                          ? 'Limited vehicle access near site'
                          : 'Access details not specified'}
                    </Text>
                  </View>
                </View>
                <View
                  className="rounded-full px-3 py-1"
                  style={{
                    backgroundColor:
                      planning.vehicle_approachability_for_dispatch === true
                        ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
                        : planning.vehicle_approachability_for_dispatch === false
                          ? isDark ? 'rgba(239,68,68,0.2)' : '#FEE2E2'
                          : palette.surfaceMuted,
                  }}
                >
                  <Text
                    className="font-madefor-semibold text-[11px]"
                    style={{
                      color:
                        planning.vehicle_approachability_for_dispatch === true
                          ? isDark ? '#6EE7B7' : '#3B6E4C'
                          : planning.vehicle_approachability_for_dispatch === false
                            ? isDark ? '#F87171' : '#B91C1C'
                            : palette.textMuted,
                    }}
                  >
                    {planning.vehicle_approachability_for_dispatch === true
                      ? 'Yes'
                      : planning.vehicle_approachability_for_dispatch === false
                        ? 'No'
                        : 'Pending'}
                  </Text>
                </View>
              </View>
            </Card>
          </View>

          {hasPrimaryContact || hasAltContact ? (
            <View>
              <SectionHeading>On-site contacts</SectionHeading>
              <Card className="overflow-hidden">
                {[
                  hasPrimaryContact
                    ? {
                        label: 'Primary',
                        name: planning.onsite_contact_person_name ?? '—',
                        phone: planning.onsite_contact_person_number,
                      }
                    : null,
                  hasAltContact
                    ? {
                        label: 'Alternate',
                        name: planning.alt_onsite_contact_person_name ?? '—',
                        phone: planning.alt_onsite_contact_person_number,
                      }
                    : null,
                ]
                  .filter((c): c is NonNullable<typeof c> => Boolean(c))
                  .map((contact, idx, arr) => {
                    const initials = contact.name
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() ?? '')
                      .join('') || 'C';
                    return (
                      <View
                        key={contact.label}
                        className="flex-row items-center gap-3 px-4 py-3.5"
                        style={
                          idx < arr.length - 1
                            ? { borderBottomWidth: 1, borderBottomColor: palette.border }
                            : undefined
                        }
                      >
                        <View
                          className="h-11 w-11 items-center justify-center rounded-full"
                          style={{
                            backgroundColor:
                              idx === 0
                                ? isDark ? 'rgba(226,88,39,0.2)' : 'rgba(226,88,39,0.12)'
                                : palette.surfaceMuted,
                          }}
                        >
                          <Text
                            className="font-sora-semibold text-[14px]"
                            style={{ color: idx === 0 ? colors.secondary : palette.textMuted }}
                          >
                            {initials}
                          </Text>
                        </View>
                        <View className="flex-1 min-w-0">
                          <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
                            <Text
                              style={{ color: palette.text }}
                              className="font-sora-semibold text-[15px]"
                              numberOfLines={1}
                            >
                              {contact.name}
                            </Text>
                            <View
                              className="rounded-full px-2 py-0.5 shrink-0"
                              style={{ backgroundColor: palette.surfaceMuted }}
                            >
                              <Text
                                className="font-madefor-medium text-[10px] uppercase tracking-[0.4px]"
                                style={{ color: palette.textMuted }}
                              >
                                {contact.label}
                              </Text>
                            </View>
                          </View>
                          {contact.phone ? (
                            <Text
                              className="mt-0.5 font-madefor text-[13px]"
                              style={{ color: palette.textMuted }}
                            >
                              {contact.phone}
                            </Text>
                          ) : null}
                        </View>
                        {contact.phone ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Call ${contact.name}`}
                            onPress={() => {
                              void Linking.openURL(`tel:${contact.phone}`);
                            }}
                            className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                            style={{
                              backgroundColor: isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8',
                            }}
                          >
                            <Icon
                              d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
                              color={isDark ? '#6EE7B7' : '#255F3A'}
                              size={17}
                            />
                          </Pressable>
                        ) : null}
                      </View>
                    );
                  })}
              </Card>
            </View>
          ) : null}

          {planning.dispatch_planning_remark ? (
            <View>
              <SectionHeading>Delivery instructions</SectionHeading>
              <Card className="overflow-hidden">
                <View
                  className="p-4"
                  style={{ borderLeftWidth: 3, borderLeftColor: colors.secondary }}
                >
                  <Text
                    className="font-madefor text-[14px] leading-[21px]"
                    style={{ color: palette.text }}
                  >
                    {planning.dispatch_planning_remark}
                  </Text>
                </View>
              </Card>
            </View>
          ) : null}

          {canEdit ? (
            <Pressable
              onPress={() => {
                setSavedNotice(false);
                setEditing(true);
              }}
              style={{ borderColor: palette.border, backgroundColor: palette.surface }}
              className="flex-row items-center justify-center gap-2 rounded-full border py-3.5 active:opacity-75"
            >
              <Icon
                d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"
                color={palette.text}
                size={15}
              />
              <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">
                Edit details
              </Text>
            </Pressable>
          ) : (
            <View
              className="flex-row items-center justify-center gap-2 rounded-2xl px-4 py-3"
              style={{ backgroundColor: palette.surfaceMuted }}
            >
              <Icon d={trackerIcons.lock} color={palette.textMuted} size={14} />
              <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                Locked after moving to the next stage.
              </Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}

export function DispatchDetailsBody({
  dispatch,
  project,
}: {
  dispatch: DispatchSummary;
  project: ProjectTrackerData['project'];
}) {
  const { palette, isDark } = useTheme();
  const hasDetails = Boolean(
    dispatch.dispatch_date ||
      dispatch.driver_name ||
      dispatch.driver_number ||
      dispatch.vehicle_no ||
      dispatch.dispatch_remark,
  );
  const dispatchDay = dispatch.dispatch_date ? formatDay(dispatch.dispatch_date) : null;

  return (
    <View className="gap-5">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{
            backgroundColor: dispatch.dispatch_date
              ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
              : isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7',
          }}
        >
          <Icon
            d={dispatch.dispatch_date ? trackerIcons.check : trackerIcons.clock}
            color={dispatch.dispatch_date ? (isDark ? '#6EE7B7' : '#3B6E4C') : (isDark ? '#FBBF24' : '#B45309')}
            size={22}
          />
        </View>
        <Text style={{ color: palette.text }} className="text-center font-sora-semibold text-[26px] tracking-[-0.7px]">
          {dispatchDay ? `Dispatched · ${dispatchDay}` : 'Dispatch to be scheduled'}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px]" style={{ color: palette.textMuted }}>
          {project.name} · {project.lead_code}
        </Text>
      </View>

      <View>
        <SectionHeading>Dispatch details</SectionHeading>
        <Card className="overflow-hidden">
          {!hasDetails ? (
            <View className="p-5">
              <Text className="font-madefor text-[14px]" style={{ color: palette.textMuted }}>
                Dispatch is yet to be scheduled. Details will appear here once scheduled.
              </Text>
            </View>
          ) : (
            [
              { label: 'Dispatch date', value: dispatchDay },
              { label: 'Driver name', value: dispatch.driver_name },
              { label: 'Driver number', value: dispatch.driver_number },
              { label: 'Vehicle no.', value: dispatch.vehicle_no },
              { label: 'Remark', value: dispatch.dispatch_remark },
            ]
              .filter((row): row is { label: string; value: string } => Boolean(row.value))
              .map((row, idx, arr) => (
                <View
                  key={row.label}
                  style={idx < arr.length - 1 ? { borderBottomWidth: 1, borderBottomColor: palette.border } : undefined}
                  className="flex-row items-start justify-between gap-4 px-4 py-3.5"
                >
                  <Text className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                    {row.label}
                  </Text>
                  <Text style={{ color: palette.text }} className="flex-1 text-right font-madefor-medium text-[14px]">
                    {row.value}
                  </Text>
                </View>
              ))
          )}
        </Card>
      </View>

      <PackSections
        compactTop
        sections={[
          {
            title: 'Dispatch Documents',
            subtitle: 'Challan, packing list & dispatch photos',
            docs: dispatch.documents,
          },
        ]}
        emptyTitle="No dispatch documents yet"
        emptySubtitle="No dispatch documents uploaded yet."
      />

      <View>
        <SectionHeading>Pending materials</SectionHeading>
        <Card className="overflow-hidden">
          {dispatch.pending_materials.length === 0 ? (
            <View className="p-5">
              <Text className="font-madefor text-[14px]" style={{ color: palette.textMuted }}>
                No pending materials recorded.
              </Text>
            </View>
          ) : (
            dispatch.pending_materials.map((item, idx) => {
              const completed = item.status.toLowerCase() === 'completed';
              const due = item.due_date ? formatDay(item.due_date) : null;
              return (
                <View
                  key={item.id}
                  style={
                    idx < dispatch.pending_materials.length - 1
                      ? { borderBottomWidth: 1, borderBottomColor: palette.border }
                      : undefined
                  }
                  className="px-4 py-3.5"
                >
                  <View className="flex-row items-start justify-between gap-3">
                    <Text style={{ color: palette.text }} className="flex-1 font-madefor-medium text-[14px] leading-5">
                      {item.remark || 'Pending material'}
                    </Text>
                    <View
                      className="rounded-full px-3 py-1"
                      style={{
                        backgroundColor: completed
                          ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
                          : isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7',
                      }}
                    >
                      <Text
                        className="font-madefor-semibold text-[11px] capitalize"
                        style={{
                          color: completed
                            ? isDark ? '#6EE7B7' : '#3B6E4C'
                            : isDark ? '#FBBF24' : '#B45309',
                        }}
                      >
                        {item.status}
                      </Text>
                    </View>
                  </View>
                  {due || item.assigned_to ? (
                    <Text className="mt-1.5 font-madefor text-[12px]" style={{ color: muted }}>
                      {[due ? `Due ${due}` : null, item.assigned_to ? `Assigned to ${item.assigned_to}` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  ) : null}
                </View>
              );
            })
          )}
        </Card>
      </View>
    </View>
  );
}

const kindLabels: Record<TrackerDocument['kind'], string> = {
  pdf: 'PDF',
  image: 'Image',
  video: 'Video',
  other: 'File',
};

const DOC_ACTION_ICONS = {
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  pdfDoc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h4',
} as const;

function DocumentRow({ document, tag }: { document: TrackerDocument; tag?: ReviewTagTone }) {
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const isImage = document.kind === 'image';

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${document.name}`}
        onPress={() => setOpen(true)}
        style={{ backgroundColor: palette.surface, borderColor: palette.border }}
        className="flex-row items-center gap-3 rounded-2xl border px-3.5 py-3 active:opacity-80"
      >
        <FileBadge kind={document.kind} />
        <View className="flex-1">
          <Text numberOfLines={1} className="font-madefor-medium text-[13px]" style={{ color: palette.text }}>
            {document.name}
          </Text>
          <View className="mt-0.5 flex-row items-center gap-2">
            <Text className="font-madefor text-[11px]" style={{ color: muted }}>
              {`${kindLabels[document.kind]} · ${formatDay(document.uploaded_at)}`}
            </Text>
            {tag ? <ReviewTag tone={tag} /> : null}
          </View>
        </View>
        <View
          className="h-9 w-9 items-center justify-center rounded-full"
          style={{ backgroundColor: palette.surfaceMuted }}
        >
          <Icon d={DOC_ACTION_ICONS.eye} color={palette.primary} size={16} />
        </View>
      </Pressable>
      {isImage ? (
        <UniversalImageViewer
          visible={open}
          images={[{ uri: document.url, name: document.name }]}
          allowDownload={false}
          onClose={() => setOpen(false)}
        />
      ) : (
        <UniversalDocumentViewer
          visible={open}
          file={{
            name: document.name,
            url: document.url,
            mimeType:
              document.kind === 'pdf'
                ? 'application/pdf'
                : document.kind === 'video'
                  ? 'video/mp4'
                  : undefined,
          }}
          allowDownload={false}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function FileBadge({ kind, pdf }: { kind?: TrackerDocument['kind']; pdf?: boolean }) {
  const resolved: TrackerDocument['kind'] = kind ?? (pdf ? 'pdf' : 'other');
  const palette =
    resolved === 'pdf'
      ? { bg: '#FEE2E2', fg: '#B91C1C', icon: DOC_ACTION_ICONS.pdfDoc }
      : resolved === 'image'
        ? { bg: '#E6EEF9', fg: '#1E4E8C', icon: trackerIcons.image }
        : resolved === 'video'
          ? { bg: '#EFE7E0', fg: colors.primary, icon: trackerIcons.play }
          : { bg: '#EFE7E0', fg: colors.secondary, icon: trackerIcons.file };

  return (
    <View
      className="h-10 w-10 items-center justify-center rounded-xl"
      style={{ backgroundColor: palette.bg }}
    >
      <Icon d={palette.icon} color={palette.fg} size={18} />
    </View>
  );
}

function ViewAllButton({ onPress }: { onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface }}
      className="mt-4 min-h-[46px] flex-row items-center justify-center gap-1.5 rounded-full active:opacity-70"
    >
      <Text style={{ color: palette.text }} className="font-madefor-semibold text-[14px]">
        View all project updates
      </Text>
      <Icon d={icons.chevronRight} color={palette.primary} size={16} />
    </Pressable>
  );
}

const kindTone: Record<string, { bg: string; fg: string; icon: string }> = {
  HOLD: { bg: '#FEF3C7', fg: '#B45309', icon: trackerIcons.pause },
  DELAYED: { bg: '#FEE2E2', fg: '#B91C1C', icon: trackerIcons.clock },
  RESUMED: { bg: '#DBEAFE', fg: '#1D4ED8', icon: trackerIcons.play },
  MILESTONE: { bg: '#DCFCE7', fg: '#15803D', icon: trackerIcons.arrow },
};

const darkKindTone: Record<string, { bg: string; fg: string; icon: string }> = {
  HOLD: { bg: 'rgba(245,158,11,0.20)', fg: '#FBBF24', icon: trackerIcons.pause },
  DELAYED: { bg: 'rgba(239,68,68,0.20)', fg: '#F87171', icon: trackerIcons.clock },
  RESUMED: { bg: 'rgba(59,130,246,0.20)', fg: '#60A5FA', icon: trackerIcons.play },
  MILESTONE: { bg: 'rgba(34,197,94,0.20)', fg: '#4ADE80', icon: trackerIcons.arrow },
};

/** A milestone reached: a compact row rather than a card. */
export function MilestoneRow({ update }: { update: TrackerUpdate }) {
  const { palette, isDark } = useTheme();
  const tone = isDark ? darkKindTone.MILESTONE : kindTone.MILESTONE;
  return (
    <View
      className="flex-row items-center gap-3 rounded-2xl border border-dashed px-3.5 py-3"
      style={{ borderColor: palette.border }}
    >
      <View
        className="h-8 w-8 items-center justify-center rounded-full"
        style={{ backgroundColor: tone.bg }}
      >
        <Icon d={tone.icon} color={tone.fg} size={16} />
      </View>
      <View className="flex-1">
        <Text className="font-madefor-semibold text-[14px]" style={{ color: palette.text }}>
          {update.title}
        </Text>
        <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          {formatDateTime(update.at)}
        </Text>
      </View>
    </View>
  );
}

/** Title, text and attachments of a published update. */
export function UpdateBody({
  update,
  compact = false,
}: {
  update: TrackerUpdate;
  compact?: boolean;
}) {
  const { palette, isDark } = useTheme();
  const media = update.files.filter((f) => f.media_type !== 'DOCUMENT');
  const photos = media.filter((f) => f.media_type === 'PHOTO');
  const docs = update.files.filter((f) => f.media_type === 'DOCUMENT');
  const tone = (isDark ? darkKindTone : kindTone)[update.kind];
  const shown = compact ? media.slice(0, 3) : media;
  const extra = compact ? media.length - shown.length : 0;

  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [activeDoc, setActiveDoc] = useState<TrackerFile | null>(null);

  return (
    <View>
      <View className="flex-row items-center justify-between gap-2">
        <View
          className="flex-row items-center gap-1.5 rounded-md px-2 py-[3px]"
          style={{ backgroundColor: tone?.bg ?? '#F1EBE7' }}
        >
          {tone ? <Icon d={tone.icon} color={tone.fg} size={11} /> : null}
          <Text
            className="font-madefor-semibold text-[11px]"
            style={{ color: tone?.fg ?? colors.primary }}
          >
            {update.stage_name}
          </Text>
        </View>
        <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          {formatDateTime(update.at)}
        </Text>
      </View>
      <Text className="mt-2.5 font-sora-semibold text-[16px] leading-[22px]" style={{ color: palette.text }}>
        {update.title}
      </Text>
      {update.description ? (
        <Text
          numberOfLines={compact ? 3 : undefined}
          className="mt-1.5 font-madefor text-[14px] leading-[21px]"
          style={{ color: palette.textMuted }}
        >
          {update.description}
        </Text>
      ) : null}

      {shown.length > 0 ? (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {shown.map((file, index) => (
            <MediaTile
              key={file.id}
              file={file}
              more={index === shown.length - 1 && extra > 0 ? extra : 0}
              onPress={() => {
                if (file.media_type === 'VIDEO') {
                  setActiveDoc(file);
                } else {
                  const idx = photos.findIndex((p) => p.id === file.id);
                  setPhotoIndex(idx >= 0 ? idx : 0);
                }
              }}
            />
          ))}
        </View>
      ) : null}
      {docs.map((file) => (
        <Pressable
          key={file.id}
          accessibilityRole="button"
          accessibilityLabel={`Open ${file.name}`}
          onPress={() => setActiveDoc(file)}
          style={{ borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surfaceMuted }}
          className="mt-3 min-h-14 flex-row items-center gap-3 rounded-[14px] px-3 py-2 active:opacity-60"
        >
          <FileBadge pdf />
          <View className="flex-1">
            <Text style={{ color: palette.text }} numberOfLines={1} className="font-madefor-medium text-[14px]">
              {file.name}
            </Text>
            <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
              Tap to open
            </Text>
          </View>
          <Icon d={trackerIcons.external} color={muted} size={18} />
        </Pressable>
      ))}

      <UniversalImageViewer
        visible={photoIndex !== null}
        images={photos.map((p) => ({ uri: p.url, name: p.name }))}
        initialIndex={photoIndex ?? 0}
        onClose={() => setPhotoIndex(null)}
      />
      <UniversalDocumentViewer
        visible={activeDoc !== null}
        file={activeDoc ? { name: activeDoc.name, url: activeDoc.url } : null}
        onClose={() => setActiveDoc(null)}
      />
    </View>
  );
}

function MediaTile({
  file,
  more,
  onPress,
}: {
  file: TrackerFile;
  more: number;
  onPress: () => void;
}) {
  const video = file.media_type === 'VIDEO';
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={`${video ? 'Play video' : 'Open photo'} ${file.name}`}
      onPress={onPress}
      className="h-[92px] w-[31%] items-center justify-center overflow-hidden rounded-xl active:opacity-80"
      style={{ backgroundColor: '#EDE6E1' }}
    >
      {video ? (
        <View className="h-10 w-10 items-center justify-center rounded-full bg-white/90">
          <Icon d={trackerIcons.play} color={colors.primary} size={18} />
        </View>
      ) : (
        <Image
          source={{ uri: file.url }}
          contentFit="cover"
          transition={150}
          accessible={false}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      )}
      {more > 0 ? (
        <View className="absolute inset-0 items-center justify-center bg-primary/70">
          <Text className="font-sora-semibold text-[15px] text-white">{`+${more}`}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function InstallationDetailsBody({
  installation,
  project,
}: {
  installation: InstallationSummary;
  project: ProjectTrackerData['project'];
}) {
  const { palette, isDark } = useTheme();
  const expectedDay = installation.expected_end_date
    ? formatDay(installation.expected_end_date)
    : null;
  const startDay = installation.actual_start_date
    ? formatDay(installation.actual_start_date)
    : null;
  const completedDay = installation.actual_completion_date
    ? formatDay(installation.actual_completion_date)
    : null;

  const updates = installation.day_wise_updates;
  const [expandedIds, setExpandedIds] = useState<number[]>(() =>
    updates.length > 0 ? [updates[0].id] : [],
  );

  const toggleDay = (id: number) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };
  const allExpanded = updates.length > 0 && expandedIds.length === updates.length;
  const toggleAllDays = () => {
    setExpandedIds(allExpanded ? [] : updates.map((u) => u.id));
  };

  return (
    <View className="gap-5">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-3.5 h-14 w-14 items-center justify-center rounded-full"
          style={{
            backgroundColor: completedDay
              ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
              : isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7',
          }}
        >
          <Icon
            d={completedDay ? trackerIcons.check : trackerIcons.clock}
            color={completedDay ? (isDark ? '#6EE7B7' : '#3B6E4C') : (isDark ? '#FBBF24' : '#B45309')}
            size={22}
          />
        </View>
        <Text style={{ color: palette.text }} className="text-center font-sora-semibold text-[25px] tracking-[-0.7px]">
          {expectedDay ? `Expected · ${expectedDay}` : 'Installation details'}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1 text-center font-madefor text-[14px]" style={{ color: palette.textMuted }}>
          {project.name} · {project.lead_code}
        </Text>
      </View>

      <Card className="p-4">
        <View className="flex-row gap-2.5">
          <View style={{ backgroundColor: palette.surfaceMuted }} className="flex-1 rounded-2xl px-3 py-2.5">
            <Text className="font-madefor text-[11px] uppercase tracking-[0.5px]" style={{ color: palette.textMuted }}>
              {completedDay ? 'Completed' : 'Started'}
            </Text>
            <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[14px]">
              {completedDay ?? startDay ?? 'Pending'}
            </Text>
          </View>
          <View style={{ backgroundColor: palette.surfaceMuted }} className="flex-1 rounded-2xl px-3 py-2.5">
            <Text className="font-madefor text-[11px] uppercase tracking-[0.5px]" style={{ color: palette.textMuted }}>
              Expected date
            </Text>
            <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[14px]">
              {expectedDay ?? 'TBA'}
            </Text>
          </View>
        </View>
      </Card>

      <View>
        <View className="mb-3.5 mt-4 flex-row items-center justify-between px-1">
          <View className="flex-row items-center gap-2">
            <Text
              accessibilityRole="header"
              className="font-madefor-medium text-[12px] uppercase tracking-[1px]"
              style={{ color: muted }}
            >
              Day-wise installation
            </Text>
            {updates.length > 0 ? (
              <View className="rounded-full bg-primary/10 px-2.5 py-0.5">
                <Text className="font-madefor-semibold text-[11px] text-primary">
                  {updates.length} {updates.length === 1 ? 'day' : 'days'}
                </Text>
              </View>
            ) : null}
          </View>
          {updates.length >= 2 ? (
            <Pressable
              accessibilityRole="button"
              onPress={toggleAllDays}
              className="rounded-full border border-secondary/25 bg-secondary/10 px-3 py-1 active:opacity-70"
            >
              <Text className="font-madefor-semibold text-[11px] text-secondary">
                {allExpanded ? 'Collapse all' : 'Expand all'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {updates.length === 0 ? (
          <Card className="p-5">
            <Text className="font-madefor text-[14px]" style={{ color: muted }}>
              No day-wise updates added yet.
            </Text>
          </Card>
        ) : (
          <View>
            {updates.map((update, idx) => {
              const isOpen = expandedIds.includes(update.id);
              const isLast = idx === updates.length - 1;
              const isLatest = idx === 0;
              const dayNumber = updates.length - idx;
              const photos = update.documents.filter((d) => d.kind === 'image');
              const videos = update.documents.filter((d) => d.kind === 'video');
              const others = update.documents.filter(
                (d) => d.kind !== 'image' && d.kind !== 'video',
              );
              const mediaPreview = update.documents.filter(
                (d) => d.kind === 'image' || d.kind === 'video',
              );

              return (
                <View key={update.id} className="flex-row gap-3">
                  {/* Left timeline rail */}
                  <View className="items-center" style={{ width: 34 }}>
                    <View
                      className="mt-3.5 h-[34px] w-[34px] items-center justify-center rounded-full"
                      style={{
                        backgroundColor: isOpen
                          ? colors.secondary
                          : isLatest
                            ? 'rgba(226,114,91,0.18)'
                            : palette.surface,
                        borderWidth: isOpen ? 0 : 1,
                        borderColor: isLatest ? 'rgba(226,114,91,0.35)' : palette.border,
                      }}
                    >
                      <Text
                        className="font-sora-semibold text-[12px]"
                        style={{ color: isOpen ? '#FFFFFF' : colors.secondary }}
                      >
                        {dayNumber}
                      </Text>
                    </View>
                    {!isLast ? (
                      <View
                        className="my-1 w-[2px] flex-1 rounded-full"
                        style={{ backgroundColor: palette.border }}
                      />
                    ) : null}
                  </View>

                  {/* Right day card */}
                  <View
                    style={[
                      isOpen ? cardShadow : undefined,
                      {
                        backgroundColor: palette.surface,
                        borderColor: isOpen
                          ? 'rgba(226,114,91,0.32)'
                          : palette.border,
                      },
                    ]}
                    className={`flex-1 rounded-[20px] border ${!isLast ? 'mb-3' : ''}`}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isOpen }}
                      onPress={() => toggleDay(update.id)}
                      className="flex-row items-start gap-3 px-4 py-3.5 active:opacity-75"
                    >
                      <View className="flex-1">
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                            {formatDay(update.update_date)}
                          </Text>
                          {isLatest ? (
                            <View className="rounded-full bg-secondary/15 px-2 py-0.5">
                              <Text className="font-madefor-semibold text-[10px] uppercase tracking-[0.4px] text-secondary">
                                Latest
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <View className="mt-1 flex-row flex-wrap items-center gap-2">
                          {update.created_by ? (
                            <Text className="font-madefor text-[11px]" style={{ color: palette.textMuted }}>
                              By {update.created_by}
                            </Text>
                          ) : null}
                          {photos.length > 0 ? (
                            <View style={{ backgroundColor: palette.surfaceMuted }} className="rounded-full px-2 py-0.5">
                              <Text
                                className="font-madefor-medium text-[10px]"
                                style={{ color: palette.textMuted }}
                              >
                                {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
                              </Text>
                            </View>
                          ) : null}
                          {videos.length > 0 ? (
                            <View style={{ backgroundColor: palette.surfaceMuted }} className="rounded-full px-2 py-0.5">
                              <Text
                                className="font-madefor-medium text-[10px]"
                                style={{ color: palette.textMuted }}
                              >
                                {videos.length} {videos.length === 1 ? 'video' : 'videos'}
                              </Text>
                            </View>
                          ) : null}
                          {others.length > 0 ? (
                            <View style={{ backgroundColor: palette.surfaceMuted }} className="rounded-full px-2 py-0.5">
                              <Text
                                className="font-madefor-medium text-[10px]"
                                style={{ color: palette.textMuted }}
                              >
                                {others.length} {others.length === 1 ? 'doc' : 'docs'}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {!isOpen && update.remark ? (
                          <Text
                            numberOfLines={1}
                            className="mt-1.5 font-madefor text-[12px]"
                            style={{ color: palette.textMuted }}
                          >
                            {update.remark}
                          </Text>
                        ) : null}

                        {!isOpen && mediaPreview.length > 0 ? (
                          <View className="mt-2 flex-row items-center gap-1.5">
                            {mediaPreview.slice(0, 4).map((m) => (
                              <View
                                key={m.id}
                                className="h-7 w-7 items-center justify-center overflow-hidden rounded-lg"
                                style={{
                                  backgroundColor: m.kind === 'video' ? '#1E1815' : palette.surfaceMuted,
                                  borderWidth: 1,
                                  borderColor: palette.border,
                                }}
                              >
                                {m.kind === 'video' ? (
                                  <Icon d={trackerIcons.play} color="#FFFFFF" size={10} />
                                ) : (
                                  <Image
                                    source={{ uri: m.url }}
                                    contentFit="cover"
                                    style={{ width: '100%', height: '100%' }}
                                  />
                                )}
                              </View>
                            ))}
                            {mediaPreview.length > 4 ? (
                              <View style={{ backgroundColor: palette.surfaceMuted }} className="h-7 items-center justify-center rounded-lg px-2">
                                <Text style={{ color: palette.text }} className="font-madefor-semibold text-[10px]">
                                  +{mediaPreview.length - 4}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                      </View>

                      <View
                        className="mt-0.5 h-7 w-7 items-center justify-center rounded-full"
                        style={{ backgroundColor: palette.surfaceMuted, transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}
                      >
                        <Icon
                          d="m6 9 6 6 6-6"
                          color={palette.textMuted}
                          size={15}
                        />
                      </View>
                    </Pressable>

                    {isOpen ? (
                      <View style={{ borderTopWidth: 1, borderTopColor: palette.border }} className="px-4 pb-4 pt-3">
                        {update.remark ? (
                          <View style={{ backgroundColor: palette.surfaceMuted }} className="rounded-2xl px-3.5 py-3">
                            <Text style={{ color: palette.text }} className="font-madefor text-[14px] leading-5">
                              {update.remark}
                            </Text>
                          </View>
                        ) : (
                          <Text className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                            No remarks for this day.
                          </Text>
                        )}
                        {update.documents.length > 0 ? (
                          <DayMediaGallery documents={update.documents} />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View>
        <SectionHeading>Installation completion</SectionHeading>
        <Card className="overflow-hidden">
          {[
            {
              label: 'Carcass installation',
              done: Boolean(installation.carcass_completed),
              date: installation.carcass_completed_at
                ? formatDay(installation.carcass_completed_at)
                : null,
            },
            {
              label: 'Shutter installation',
              done: Boolean(installation.shutter_completed),
              date: installation.shutter_completed_at
                ? formatDay(installation.shutter_completed_at)
                : null,
            },
          ].map((step, idx, arr) => (
            <View
              key={step.label}
              style={idx < arr.length - 1 ? { borderBottomWidth: 1, borderBottomColor: palette.border } : undefined}
              className="flex-row items-center justify-between gap-3 px-4 py-3.5"
            >
              <View className="flex-row flex-1 items-center gap-3">
                <View
                  className="h-8 w-8 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: step.done
                      ? isDark ? 'rgba(59,110,76,0.22)' : '#E5F2E8'
                      : palette.surfaceMuted,
                  }}
                >
                  <Icon
                    d={step.done ? trackerIcons.check : trackerIcons.clock}
                    color={step.done ? (isDark ? '#6EE7B7' : '#3B6E4C') : palette.textMuted}
                    size={15}
                  />
                </View>
                <View className="flex-1">
                  <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px]">
                    {step.label}
                  </Text>
                  {step.done && step.date ? (
                    <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                      {step.date}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View
                className="rounded-full px-3 py-1"
                style={{
                  backgroundColor: step.done ? '#E5F2E8' : 'rgba(73,54,48,0.08)',
                }}
              >
                <Text
                  className="font-madefor-semibold text-[12px]"
                  style={{ color: step.done ? '#3B6E4C' : 'rgba(73,54,48,0.65)' }}
                >
                  {step.done ? 'Completed' : 'Pending'}
                </Text>
              </View>
            </View>
          ))}
        </Card>
      </View>
    </View>
  );
}

function DayMediaGallery({ documents }: { documents: TrackerDocument[] }) {
  const { palette } = useTheme();
  const [mediaIndex, setMediaIndex] = useState<number | null>(null);

  const media = documents.filter((d) => d.kind === 'image' || d.kind === 'video');
  const otherDocs = documents.filter((d) => d.kind !== 'image' && d.kind !== 'video');
  const maxVisible = 3;
  const visibleMedia = media.slice(0, maxVisible);
  const extraCount = Math.max(0, media.length - maxVisible);

  return (
    <View className="mt-3 gap-2.5">
      {media.length > 0 ? (
        <View className="flex-row gap-2">
          {visibleMedia.map((item, idx) => {
            const isVideo = item.kind === 'video';
            const showMore = idx === maxVisible - 1 && extraCount > 0;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="imagebutton"
                accessibilityLabel={
                  showMore
                    ? `View all ${media.length} media items`
                    : `${isVideo ? 'Play video' : 'Open photo'} ${item.name}`
                }
                onPress={() => setMediaIndex(idx)}
                className="flex-1 aspect-square items-center justify-center overflow-hidden rounded-2xl border active:opacity-80"
                style={{
                  borderColor: palette.border,
                  backgroundColor: isVideo ? '#1E1815' : palette.surfaceMuted,
                  ...(visibleMedia.length === 1 ? { maxWidth: 140 } : {}),
                }}
              >
                {isVideo ? (
                  <>
                    <View className="h-9 w-9 items-center justify-center rounded-full bg-white/95 pl-0.5">
                      <Icon d={trackerIcons.play} color={colors.primary} size={15} />
                    </View>
                    {!showMore ? (
                      <View className="absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5">
                        <Text className="font-madefor-semibold text-[9px] uppercase tracking-[0.5px] text-white">
                          Video
                        </Text>
                      </View>
                    ) : null}
                  </>
                ) : (
                  <Image
                    source={{ uri: item.url }}
                    contentFit="cover"
                    transition={150}
                    accessible={false}
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                  />
                )}
                {showMore ? (
                  <View
                    className="absolute inset-0 items-center justify-center"
                    style={{ backgroundColor: 'rgba(0,0,0,0.58)' }}
                  >
                    <Text className="font-sora-semibold text-[20px] text-white">
                      {`+${extraCount}`}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {otherDocs.length > 0 ? (
        <View className="gap-2">
          {otherDocs.map((doc) => (
            <DocumentRow key={doc.id} document={doc} />
          ))}
        </View>
      ) : null}

      <UniversalImageViewer
        visible={mediaIndex !== null}
        images={media.map((m) => ({
          uri: m.url,
          name: m.name,
          kind: m.kind === 'video' ? 'video' : 'image',
        }))}
        initialIndex={mediaIndex ?? 0}
        onClose={() => setMediaIndex(null)}
      />
    </View>
  );
}

/** Dedicated Pre-production (Tech Check & Order Login) detail view. */
export function PreProductionDetailsBody({
  preProduction,
  project,
}: {
  preProduction: NonNullable<ProjectTrackerData['pre_production']>;
  project: ProjectTrackerData['project'];
}) {
  const { palette, isDark } = useTheme();
  const tcDone = Boolean(preProduction.tech_check_completed_at);
  const olDone = Boolean(preProduction.order_login_completed_at);
  const olStarted = Boolean(preProduction.order_login_started_at);

  const renderStepCard = ({
    title,
    subtitle,
    startedAt,
    completedAt,
    statusLabel,
    tone,
  }: {
    title: string;
    subtitle: string;
    startedAt: string | null;
    completedAt: string | null;
    statusLabel: string;
    tone: 'done' | 'active' | 'pending';
  }) => {
    const bg =
      tone === 'done'
        ? isDark
          ? 'rgba(59,110,76,0.22)'
          : '#E5F2E8'
        : tone === 'active'
          ? isDark
            ? 'rgba(226,88,39,0.2)'
            : '#FFF1EB'
          : palette.surfaceMuted;
    const fg =
      tone === 'done'
        ? isDark
          ? '#6EE7B7'
          : '#3B6E4C'
        : tone === 'active'
          ? colors.secondary
          : palette.textMuted;

    return (
      <Card className="p-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1">
            <Text style={{ color: palette.text }} className="font-sora-semibold text-[16px]">
              {title}
            </Text>
            <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[12px]">
              {subtitle}
            </Text>
          </View>
          <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: bg }}>
            <Text className="font-madefor-semibold text-[11px]" style={{ color: fg }}>
              {statusLabel}
            </Text>
          </View>
        </View>

        <View className="mt-3.5 flex-row gap-2.5">
          <View
            className="flex-1 rounded-2xl px-3 py-2.5"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            <Text
              className="font-madefor text-[11px] uppercase tracking-[0.5px]"
              style={{ color: palette.textMuted }}
            >
              Completion date
            </Text>
            <Text style={{ color: palette.text }} className="mt-1 font-sora-semibold text-[14px]">
              {completedAt ? formatDay(completedAt) : 'Pending'}
            </Text>
          </View>
        </View>
      </Card>
    );
  };

  return (
    <View className="gap-4">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-3.5 h-14 w-14 items-center justify-center rounded-full"
          style={{
            backgroundColor: olDone
              ? isDark
                ? 'rgba(59,110,76,0.22)'
                : '#E5F2E8'
              : isDark
                ? 'rgba(226,88,39,0.2)'
                : '#FFF1EB',
          }}
        >
          <Icon
            d={olDone ? trackerIcons.check : trackerIcons.clock}
            color={olDone ? (isDark ? '#6EE7B7' : '#3B6E4C') : colors.secondary}
            size={22}
          />
        </View>
        <Text
          style={{ color: palette.text }}
          className="text-center font-sora-semibold text-[24px] tracking-[-0.6px]"
        >
          {olDone ? 'Pre-Production done' : 'Pre-Production'}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text
          className="mt-1 text-center font-madefor text-[14px]"
          style={{ color: palette.textMuted }}
        >
          {project.name} · {project.lead_code}
        </Text>
      </View>

      {renderStepCard({
        title: 'Technical Check',
        subtitle: 'Measurements & design verification before order login',
        startedAt: preProduction.tech_check_started_at,
        completedAt: preProduction.tech_check_completed_at,
        statusLabel: tcDone ? 'Completed' : 'In progress',
        tone: tcDone ? 'done' : 'active',
      })}

      {renderStepCard({
        title: 'Order Login',
        subtitle: 'Preparing production files & logging order for factory',
        startedAt: preProduction.order_login_started_at,
        completedAt: preProduction.order_login_completed_at,
        statusLabel: olDone ? 'Completed' : olStarted ? 'In progress' : 'Pending',
        tone: olDone ? 'done' : olStarted ? 'active' : 'pending',
      })}
    </View>
  );
}
