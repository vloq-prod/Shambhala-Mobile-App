import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ReactElement, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { ReviewBottomBar } from '@/components/design-review';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import {
  BookingDetailsBody,
  ClientApprovalDetailsBody,
  ClientDocsDetailsBody,
  DispatchDetailsBody,
  DispatchPlanningDetailsBody,
  FinalMeasurementDetailsBody,
  HandoverDetailsView,
  InstallationDetailsBody,
  MilestoneRow,
  PreProductionDetailsBody,
  ProductionDetailsView,
  ProjectTracker,
  ServicingDetailsView,
  ReadyToDispatchDetailsView,
  UsableHandoverDetailsView,
  SiteReadinessDetailsBody,
  UpdateBody,
} from '@/components/project-tracker';
import { BrandMark, Chip, cardShadow, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { usePullToRefresh } from '@/lib/use-pull-refresh';
import { useTheme } from '@/providers/theme-provider';
import {
  type ClientProject,
  projectTitle,
  type StageKey,
  stageLabel,
  useProjectTracker,
  useProjectUpdates,
} from '@/lib/projects-api';

const canvas = colors.background;

type QueryState = {
  isPending: boolean;
  isError: boolean;
  isRefetching: boolean;
  refetch: () => unknown;
};

/** Page shell shared by the Project tab screens: title block, list and its states. */
export function ProjectListScreen<T>({
  header,
  query,
  data,
  renderItem,
  keyOf,
  emptyText,
}: {
  header: ReactElement;
  query: QueryState;
  data: T[] | undefined;
  renderItem: (item: T) => ReactElement;
  keyOf: (item: T) => string;
  emptyText: string;
}) {
  const padding = useTabScreenPadding();
  const { palette } = useTheme();

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <FlashList
        {...tabScrollProps}
        data={data ?? []}
        keyExtractor={keyOf}
        renderItem={({ item }) => <View className="pb-3">{renderItem(item)}</View>}
        ListHeaderComponent={header}
        ListFooterComponent={<BrandMark />}
        ListEmptyComponent={
          <View className="items-center pt-16">
            {query.isPending ? (
              <ActivityIndicator color={colors.secondary} />
            ) : query.isError ? (
              <>
                <Text style={{ color: palette.textMuted }} className="font-madefor text-[15px]">
                  Couldn’t load your projects.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void query.refetch()}
                  style={{ borderColor: palette.border, backgroundColor: palette.surface }}
                  className="mt-4 min-h-11 justify-center rounded-full border px-5 active:opacity-70"
                >
                  <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px]">Try again</Text>
                </Pressable>
              </>
            ) : (
              <Text style={{ color: palette.textMuted }} className="font-madefor text-[15px]">{emptyText}</Text>
            )}
          </View>
        }
        refreshControl={
          <RefreshControl {...usePullToRefresh(() => query.refetch())} />
        }
        contentContainerStyle={{
          ...padding,
          paddingHorizontal: 24,
        }}
      />
    </View>
  );
}

export function ScreenTitle({
  title,
  subtitle,
  onBack,
  compact = false,
}: {
  title: string;
  subtitle?: string | null;
  onBack?: () => void;
  /** Smaller type for long titles such as product type names. */
  compact?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View className="mb-6">
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to projects"
          onPress={onBack}
          hitSlop={8}
          className="-ml-2 mb-3 h-11 w-11 items-center justify-center rounded-full active:opacity-60"
        >
          <Icon d={icons.chevronLeft} color={palette.primary} size={24} />
        </Pressable>
      ) : null}
      <Text
        accessibilityRole="header"
        style={{ color: palette.text }}
        className={`font-sora-semibold ${compact ? 'text-[20px] leading-[26px] tracking-[-0.5px]' : 'text-[28px] leading-[36px] tracking-[-1px]'}`}
      >
        {title}
        <Text className="text-secondary">.</Text>
      </Text>
      {subtitle ? (
        <Text
          style={{ color: palette.textMuted }}
          className={`mt-1 font-madefor ${compact ? 'text-[12px]' : 'text-[14px]'}`}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <Text
      className="mb-3 font-madefor-medium text-[12px] uppercase tracking-[1px]"
      style={{ color: palette.textMuted }}
    >
      {children}
    </Text>
  );
}

export function ProjectCard({ project, onPress }: { project: ClientProject; onPress: () => void }) {
  const { palette } = useTheme();
  const stage = stageLabel(project.stage);
  const count = project.instance_count;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the project tracker"
      onPress={onPress}
      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
      className="rounded-[20px] border p-4 active:opacity-70"
    >
      <View className="flex-row items-start gap-3">
        <View className="flex-1">
          <Text className="font-madefor-medium text-[12px] uppercase tracking-[1px] text-secondary">
            {project.lead_code}
          </Text>
          <Text className="mt-1 font-sora-semibold text-[17px]" style={{ color: palette.text }}>
            {projectTitle(project)}
          </Text>
          {project.site_address ? (
            <Text
              numberOfLines={2}
              style={{ color: palette.textMuted }}
              className="mt-1 font-madefor text-[13px] leading-5"
            >
              {project.site_address}
            </Text>
          ) : null}
        </View>
        <Icon d={icons.chevronRight} color={palette.textMuted} />
      </View>
      <View className="mt-3 flex-row flex-wrap items-center gap-2">
        {stage ? <Chip label={stage} tone="accent" /> : null}
        <Chip label={`${count} ${count === 1 ? 'item' : 'items'}`} />
      </View>
    </Pressable>
  );
}

/** A booking's tracker, with pull-to-refresh. */
export function ProjectTrackerScreen({
  leadId,
  focus,
  onBack,
}: {
  leadId: number | undefined;
  focus?: string;
  onBack?: () => void;
}) {
  const padding = useTabScreenPadding();
  const { palette } = useTheme();
  const tracker = useProjectTracker(leadId);
  const scrollRef = useRef<any>(null);
  const servicingYRef = useRef<number | null>(null);
  const handoverYRef = useRef<number | null>(null);
  const usableHandoverYRef = useRef<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      const targetY =
        focus === 'servicing'
          ? servicingYRef.current
          : focus === 'handover'
            ? handoverYRef.current
            : focus === 'usable_handover'
              ? usableHandoverYRef.current
              : null;
      if (targetY !== null) {
        setTimeout(() => {
          scrollRef.current?.scrollTo({ y: Math.max(0, targetY - 16), animated: true });
        }, 120);
      }
    }, [focus]),
  );

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <KeyboardAwareScrollView
        ref={scrollRef}
        {...tabScrollProps}
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...padding, paddingHorizontal: 16 }}
        refreshControl={
          <RefreshControl {...usePullToRefresh(() => tracker.refetch())} />
        }
      >
        {onBack ? <BackButton label="Back to projects" onPress={onBack} /> : null}
        {tracker.data ? (
          <ProjectTracker
            data={tracker.data}
            onServicingLayout={(y) => {
              servicingYRef.current = y;
              if (focus === 'servicing') {
                setTimeout(() => {
                  scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
                }, 120);
              }
            }}
            onHandoverLayout={(y) => {
              handoverYRef.current = y;
              if (focus === 'handover') {
                setTimeout(() => {
                  scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
                }, 120);
              }
            }}
            onUsableHandoverLayout={(y) => {
              usableHandoverYRef.current = y;
              if (focus === 'usable_handover') {
                setTimeout(() => {
                  scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
                }, 120);
              }
            }}
            onOpenUpdates={() =>
              router.push({ pathname: '/project/updates/[leadId]', params: { leadId: String(leadId) } })
            }
            onOpenStage={(stageKey) => {
              const pathname =
                stageKey === 'BOOKING'
                  ? '/project/booking/[leadId]'
                  : stageKey === 'FINAL_MEASUREMENT'
                    ? '/project/final-measurement/[leadId]'
                    : stageKey === 'SITE_READINESS'
                      ? '/project/site-readiness/[leadId]'
                      : stageKey === 'DISPATCH_PLANNING'
                        ? '/project/dispatch-planning/[leadId]'
                        : stageKey === 'DISPATCH'
                          ? '/project/dispatch/[leadId]'
                        : (stageKey as string) === 'PRE_PRODUCTION'
                          ? '/project/pre-production/[leadId]'
                        : stageKey === 'PRODUCTION'
                          ? '/project/production/[leadId]'
                          : stageKey === 'READY_TO_DISPATCH'
                            ? '/project/ready-to-dispatch/[leadId]'
                          : stageKey === 'INSTALLATION'
                            ? '/project/installation/[leadId]'
                            : stageKey === 'USABLE_HANDOVER'
                              ? '/project/usable-handover/[leadId]'
                              : stageKey === 'HANDOVER'
                                ? '/project/handover/[leadId]'
                                : stageKey === 'SERVICING'
                                  ? '/project/servicing/[leadId]'
                                  : '/project/client-approval/[leadId]';
              router.push({ pathname, params: { leadId: String(leadId) } });
            }}
          />
        ) : (
          <LoadState
            pending={tracker.isPending}
            error={tracker.isError}
            errorText="Couldn’t load your project."
            onRetry={() => void tracker.refetch()}
          />
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

function StageDetailShell({
  leadId,
  title,
  navTitle,
  onBack,
  renderBody,
}: {
  leadId: number | undefined;
  title?: string;
  navTitle?: string;
  onBack: () => void;
  renderBody: (data: NonNullable<ReturnType<typeof useProjectTracker>['data']>) => React.ReactNode;
}) {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const padding = useTabScreenPadding();
  const { palette } = useTheme();
  const tracker = useProjectTracker(leadId);
  const project = tracker.data?.project;

  const handleBack = useCallback(() => {
    if (from === 'chat' && leadId !== undefined) {
      router.replace({
        pathname: '/project/[leadId]',
        params: { leadId: String(leadId) },
      });
      return;
    }
    onBack();
  }, [from, leadId, onBack]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        handleBack();
        return true;
      });
      return () => sub.remove();
    }, [handleBack]),
  );

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <KeyboardAwareScrollView
        {...tabScrollProps}
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...padding, paddingHorizontal: 16, flexGrow: 1 }}
        refreshControl={
          <RefreshControl {...usePullToRefresh(() => tracker.refetch())} />
        }
      >
        {navTitle ? (
          <View className="mb-3 flex-row items-center gap-3.5">
            <Pressable
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel={`Back from ${navTitle}`}
              hitSlop={8}
              className="h-11 w-11 items-center justify-center rounded-full border active:opacity-70"
              style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Icon d={icons.chevronLeft} color={palette.primary} size={20} />
            </Pressable>
            <Text
              style={{ color: palette.text }}
              className="font-sora-semibold text-[18px] tracking-[-0.3px]"
            >
              {navTitle}
            </Text>
          </View>
        ) : (
          <>
            <BackButton label="Back to project" onPress={handleBack} />
            {title ? (
              <>
                <Text style={{ color: palette.text }} className="mt-3 font-sora-semibold text-[24px] tracking-[-0.8px]">
                  {title}
                  <Text className="text-secondary">.</Text>
                </Text>
                <Text style={{ color: palette.textMuted }} className="mb-4 mt-1 font-madefor text-[14px]">
                  {project ? `${project.name} · ${project.lead_code}` : 'Project details'}
                </Text>
              </>
            ) : null}
          </>
        )}

        {tracker.data ? (
          <>
            {renderBody(tracker.data)}
            <BrandMark />
          </>
        ) : (
          <LoadState
            pending={tracker.isPending}
            error={tracker.isError}
            errorText="Couldn’t load details."
            onRetry={() => void tracker.refetch()}
          />
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

/** Dedicated Booking confirmation details screen. */
export function ReadyToDispatchDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="RTD Sites"
      onBack={onBack}
      renderBody={(data) => (
        <ReadyToDispatchDetailsView readyToDispatch={data.ready_to_dispatch} />
      )}
    />
  );
}

export function UsableHandoverDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Usable Handover"
      onBack={onBack}
      renderBody={(data) => (
        <UsableHandoverDetailsView
          leadId={data.project.lead_id}
          usableHandover={data.usable_handover}
          data={data}
        />
      )}
    />
  );
}

export function HandoverDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Final Handover"
      onBack={onBack}
      renderBody={(data) => (
        <HandoverDetailsView leadId={leadId} finalHandover={data.final_handover} data={data} />
      )}
    />
  );
}

export function DispatchPlanningDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Dispatch Planning"
      onBack={onBack}
      renderBody={(data) =>
        data.dispatch_planning ? (
          <DispatchPlanningDetailsBody
            leadId={leadId}
            planning={data.dispatch_planning}
            project={data.project}
            canEdit={
              data.stages.find((s) => s.key === 'DISPATCH_PLANNING')?.status !== 'COMPLETED'
            }
          />
        ) : (
          <EmptyStageNotice text="Your dispatch planning details will appear here once updated by our team." />
        )
      }
    />
  );
}

export function ServicingDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Servicing"
      onBack={onBack}
      renderBody={(data) => <ServicingDetailsView servicing={data.servicing} project={data.project} />}
    />
  );
}

export function ProductionDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Production Details"
      onBack={onBack}
      renderBody={(data) => <ProductionDetailsView production={data.production} />}
    />
  );
}

function EmptyStageNotice({ text }: { text: string }) {
  const { palette } = useTheme();
  return (
    <View
      style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}
      className="rounded-[22px] p-5"
    >
      <Text style={{ color: palette.textMuted }} className="font-madefor text-[14px]">
        {text}
      </Text>
    </View>
  );
}

export function PreProductionDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Pre-Production"
      onBack={onBack}
      renderBody={(data) =>
        data.pre_production ? (
          <PreProductionDetailsBody preProduction={data.pre_production} project={data.project} />
        ) : (
          <EmptyStageNotice text="Pre-Production details are not available yet." />
        )
      }
    />
  );
}

export function BookingDetailsScreen({ leadId, onBack }: { leadId: number | undefined; onBack: () => void }) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Booking Details"
      onBack={onBack}
      renderBody={(data) =>
        data.booking ? (
          <BookingDetailsBody booking={data.booking} project={data.project} />
        ) : (
          <EmptyStageNotice text="Booking details are not available yet." />
        )
      }
    />
  );
}

/** Dedicated Final measurement details screen. */
export function FinalMeasurementDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Final Measurement"
      onBack={onBack}
      renderBody={(data) =>
        data.final_measurement ? (
          <FinalMeasurementDetailsBody
            fm={data.final_measurement}
            project={data.project}
            fmChecklist={data.fm_checklist}
            scheduledAt={
              data.stages.find((s) => s.key === 'FINAL_MEASUREMENT')?.latest_expected_date ??
              (data.current?.key === 'FINAL_MEASUREMENT'
                ? data.current.latest_expected_date
                : undefined)
            }
          />
        ) : (
          <EmptyStageNotice text="Final measurement details are not available yet." />
        )
      }
    />
  );
}

/** Dedicated Client approval documents screen (PPT & Quotation). */
export function ClientApprovalDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  // Shares the tracker query cache with the shell; decides the merged-stage title.
  const docs = useProjectTracker(leadId).data?.client_docs;
  const merged = Boolean(docs);

  return (
    <View className="flex-1">
      <StageDetailShell
        leadId={leadId}
        navTitle={merged ? 'Client Docs & Approval' : 'Client Approval'}
        onBack={onBack}
        renderBody={(data) =>
          data.client_docs ? (
            <ClientDocsDetailsBody docs={data.client_docs} project={data.project} />
          ) : data.client_approval ? (
            <ClientApprovalDetailsBody approval={data.client_approval} project={data.project} />
          ) : (
            <EmptyStageNotice text="Client approval documents are not available yet." />
          )
        }
      />
      <ReviewBottomBar leadId={leadId} docs={docs} />
    </View>
  );
}

/** Dedicated Site readiness checklist screen. */
export function SiteReadinessDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Site Readiness"
      onBack={onBack}
      renderBody={(data) =>
        data.site_readiness ? (
          <SiteReadinessDetailsBody readiness={data.site_readiness} project={data.project} leadId={leadId} />
        ) : (
          <EmptyStageNotice text="Site readiness checklist is not available yet." />
        )
      }
    />
  );
}

/** Dedicated Dispatch details, documents & pending materials screen. */
export function DispatchDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Dispatch"
      onBack={onBack}
      renderBody={(data) =>
        data.dispatch ? (
          <DispatchDetailsBody dispatch={data.dispatch} project={data.project} />
        ) : (
          <EmptyStageNotice text="Dispatch details are not available yet." />
        )
      }
    />
  );
}

/** Dedicated Installation schedule & assigned installers screen. */
export function InstallationDetailsScreen({
  leadId,
  onBack,
}: {
  leadId: number | undefined;
  onBack: () => void;
}) {
  return (
    <StageDetailShell
      leadId={leadId}
      navTitle="Installation"
      onBack={onBack}
      renderBody={(data) =>
        data.installation ? (
          <InstallationDetailsBody installation={data.installation} project={data.project} />
        ) : (
          <EmptyStageNotice text="Installation details are not available yet." />
        )
      }
    />
  );
}

/** Published project updates, newest first, filterable by stage. */
export function ProjectUpdatesScreen({ leadId, onBack }: { leadId: number | undefined; onBack: () => void }) {
  const padding = useTabScreenPadding();
  const { palette } = useTheme();
  const updates = useProjectUpdates(leadId);
  const tracker = useProjectTracker(leadId);
  const shown = updates.data ?? [];
  const project = tracker.data?.project;

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <ScrollView
        {...tabScrollProps}
        contentContainerStyle={{ ...padding, paddingHorizontal: 16, flexGrow: 1 }}
        refreshControl={
          <RefreshControl {...usePullToRefresh(() => updates.refetch())} />
        }
      >
        <View className="flex-row items-center gap-3">
          <BackButton label="Back to tracker" onPress={onBack} inline />
          <View className="flex-1">
            <Text
              accessibilityRole="header"
              style={{ color: palette.text }}
              className="font-sora-semibold text-[20px] tracking-[-0.3px]"
            >
              Project updates
            </Text>
            {project ? (
              <Text numberOfLines={1} className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                {`${project.name} · ${project.lead_code}`}
              </Text>
            ) : null}
          </View>
        </View>

        {updates.data ? (
          <View className="mt-[18px] gap-3">
            {shown.length === 0 ? (
              <Text className="pt-10 text-center font-madefor text-[15px]" style={{ color: palette.textMuted }}>
                No updates yet.
              </Text>
            ) : (
              shown.map((update) =>
                update.kind === 'MILESTONE' ? (
                  <MilestoneRow key={update.id} update={update} />
                ) : (
                  <View
                    key={update.id}
                    style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
                    className="rounded-[22px] border p-4"
                  >
                    <UpdateBody update={update} />
                  </View>
                ),
              )
            )}
          </View>
        ) : (
          <LoadState
            pending={updates.isPending}
            error={updates.isError}
            errorText="Couldn’t load project updates."
            onRetry={() => void updates.refetch()}
          />
        )}
        <BrandMark />
      </ScrollView>
    </View>
  );
}

function BackButton({ label, onPress, inline = false }: { label: string; onPress: () => void; inline?: boolean }) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
      className={`h-11 w-11 items-center justify-center rounded-full border active:opacity-60 ${inline ? '' : 'mb-3'}`}
    >
      <Icon d={icons.chevronLeft} color={palette.primary} size={20} />
    </Pressable>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { isDark, palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        backgroundColor: active ? colors.secondary : palette.surface,
        borderColor: active ? colors.secondary : palette.border,
      }}
      className="h-9 items-center justify-center rounded-full border px-4 active:opacity-70"
    >
      <Text
        className="font-madefor-semibold text-[13px]"
        style={{ color: active ? '#FFFFFF' : isDark ? palette.text : colors.primary }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function LoadState({
  pending,
  error,
  errorText,
  onRetry,
}: {
  pending: boolean;
  error: boolean;
  errorText: string;
  onRetry: () => void;
}) {
  const { palette } = useTheme();
  if (pending) return <ActivityIndicator style={{ paddingTop: 64 }} color={colors.secondary} />;
  if (!error) return null;
  return (
    <View className="items-center pt-16">
      <Text style={{ color: palette.textMuted }} className="font-madefor text-[15px]">{errorText}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
        className="mt-4 min-h-11 justify-center rounded-full border px-5 active:opacity-70"
      >
        <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px]">Try again</Text>
      </Pressable>
    </View>
  );
}
