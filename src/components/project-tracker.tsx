import { format, parseISO } from 'date-fns';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useState, type PropsWithChildren } from 'react';
import { Pressable, Text, View } from 'react-native';

import { UniversalDocumentViewer } from '@/components/file-viewer/UniversalDocumentViewer';
import { UniversalImageViewer } from '@/components/file-viewer/UniversalImageViewer';
import {
  ChangeRequestCard,
  reviewHeadline,
  ReviewActions,
  ReviewTag,
  type ReviewTagTone,
} from '@/components/design-review';
import { BrandMark, cardShadow, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import {
  type BookingConfirmation,
  type ClientApprovalSummary,
  type ClientDocsSummary,
  type DesignSelectionGroup,
  type InstanceDesignSelections,
  type CurrentStage,
  type FinalMeasurementSummary,
  type ProjectTrackerData,
  type StageStatus,
  type TrackerDocument,
  type TrackerFile,
  type TrackerStage,
  type TrackerUpdate,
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
} as const;

/** "2026-12-24" or an ISO timestamp -> "24 Dec 2026". */
export const formatDay = (value: string | null | undefined) =>
  value ? format(parseISO(value), 'd MMM yyyy') : null;
export const formatDateTime = (value: string) => format(parseISO(value), 'd MMM yyyy · h:mm a');

export const openLink = (url: string) => {
  WebBrowser.openBrowserAsync(url, { toolbarColor: colors.background }).catch(() => {
    // Nothing to recover; the control stays tappable.
  });
};

export function StatusChip({ status, onDark = false }: { status: StageStatus; onDark?: boolean }) {
  const meta = statusMeta[status];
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
  return (
    <Text
      accessibilityRole="header"
      className="mb-3.5 mt-8 px-1 font-madefor-medium text-[12px] uppercase tracking-[1px]"
      style={{ color: muted }}
    >
      {children}
    </Text>
  );
}

function Card({ children, className = '' }: PropsWithChildren<{ className?: string }>) {
  return (
    <View
      style={cardShadow}
      className={`rounded-[24px] border border-primary/10 bg-white p-5 ${className}`}
    >
      {children}
    </View>
  );
}

export function ProjectTracker({
  data,
  onOpenUpdates,
  onOpenStage,
}: {
  data: ProjectTrackerData;
  onOpenUpdates: () => void;
  onOpenStage?: (stageKey: 'BOOKING' | 'FINAL_MEASUREMENT' | 'CLIENT_APPROVAL') => void;
}) {
  const { current, project } = data;
  return (
    <View>
      <Overview data={data} />
      {project.completed ? (
        <ReadOnlyNotice />
      ) : current?.hold ? (
        <HoldCard stage={current} />
      ) : current ? (
        <CurrentStageCard stage={current} />
      ) : null}

      <SectionHeading>Project journey</SectionHeading>
      <Card className="px-[18px] pb-1.5">
        {data.stages.map((stage, index) => {
          const onPress =
            stage.key === 'BOOKING' && data.booking && onOpenStage
              ? () => onOpenStage('BOOKING')
              : stage.key === 'FINAL_MEASUREMENT' && data.final_measurement && onOpenStage
                ? () => onOpenStage('FINAL_MEASUREMENT')
                : stage.key === 'CLIENT_APPROVAL' &&
                    (data.client_docs || data.client_approval) &&
                    onOpenStage
                  ? () => onOpenStage('CLIENT_APPROVAL')
                  : undefined;

          return (
            <Milestone
              key={stage.key}
              stage={stage}
              current={stage.key === current?.key}
              last={index === data.stages.length - 1}
              onPress={onPress}
            />
          );
        })}
      </Card>

      <SectionHeading>Latest update</SectionHeading>
      {data.latest_update ? (
        <Card className="p-[18px]">
          <UpdateBody update={data.latest_update} compact />
          <ViewAllButton onPress={onOpenUpdates} />
        </Card>
      ) : (
        <Card className="p-[18px]">
          <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: body }}>
            Updates from our team will appear here as your project moves ahead.
          </Text>
        </Card>
      )}

      <BrandMark />
    </View>
  );
}

function Overview({ data }: { data: ProjectTrackerData }) {
  const { project, current, expected_completion: expected } = data;
  const changed = expected.latest && expected.original && expected.latest !== expected.original;

  return (
    <View className="rounded-[28px] bg-primary px-5 pb-5 pt-[22px]">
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
            <Text className="font-madefor text-[12px] text-white/70">Expected completion</Text>
            <Text className="mt-1 font-sora-semibold text-[17px] text-white">
              {formatDay(expected.latest) ?? 'To be confirmed'}
            </Text>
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
  const { project, stages, current } = data;
  return (
    <View
      className="mt-5"
      accessible
      accessibilityLabel={`${project.milestones_completed} of ${project.milestones_total} milestones completed`}
    >
      <View className="flex-row gap-1">
        {stages.map((stage) => {
          const color =
            stage.status === 'COMPLETED'
              ? '#4ADE80'
              : stage.key === current?.key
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
          {`${project.milestones_completed} of ${project.milestones_total} milestones completed`}
        </Text>
      )}
    </View>
  );
}

function Detail({ label, children }: PropsWithChildren<{ label: string }>) {
  return (
    <View className="w-[47%]">
      <Text className="font-madefor text-[12px]" style={{ color: muted }}>
        {label}
      </Text>
      <View className="mt-1">{children}</View>
    </View>
  );
}

const DetailText = ({ children, struck = false }: { children: string; struck?: boolean }) => (
  <Text
    className="font-madefor-semibold text-[14px]"
    style={
      struck ? { color: muted, textDecorationLine: 'line-through' } : { color: colors.primary }
    }
  >
    {children}
  </Text>
);

function CurrentStageCard({ stage }: { stage: CurrentStage }) {
  return (
    <Card className="mt-4">
      <View className="flex-row items-center justify-between">
        <Text
          className="font-madefor-medium text-[12px] uppercase tracking-[1px]"
          style={{ color: muted }}
        >
          Current stage
        </Text>
        <StatusChip status={stage.status} />
      </View>
      <Text className="mt-2 font-sora-semibold text-[22px] tracking-[-0.4px] text-primary">
        {stage.name}
      </Text>
      <Text className="mt-1.5 font-madefor text-[14px] leading-[21px]" style={{ color: body }}>
        {stage.description}
      </Text>

      <View className="mt-[18px] flex-row flex-wrap justify-between gap-y-3.5">
        <Detail label="Started on">
          <DetailText>{formatDay(stage.started_at) ?? '—'}</DetailText>
        </Detail>
        <Detail label="Responsible team">
          <DetailText>{stage.department}</DetailText>
        </Detail>
        <StageDates stage={stage} />
      </View>

      <ItemStatuses stage={stage} />

      {stage.remark ? (
        <View className="mt-4 rounded-2xl p-3.5" style={{ backgroundColor: canvas }}>
          <View className="flex-row items-center justify-between">
            <Text className="font-madefor-semibold text-[12px] text-primary">Latest remark</Text>
            {stage.remark_at ? (
              <Text className="font-madefor text-[12px]" style={{ color: muted }}>
                {formatDateTime(stage.remark_at)}
              </Text>
            ) : null}
          </View>
          <Text className="mt-1.5 font-madefor text-[14px] leading-[21px] text-primary">
            {stage.remark}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

/** Original and latest approved dates; the original is struck through once revised. */
function StageDates({ stage }: { stage: TrackerStage }) {
  if (!stage.original_expected_date) {
    return (
      <Detail label="Expected completion">
        <DetailText>Date to be confirmed</DetailText>
      </Detail>
    );
  }
  if (!stage.revised) {
    return (
      <Detail label="Expected completion">
        <DetailText>{formatDay(stage.original_expected_date)!}</DetailText>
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
  if (!stage.items) return null;
  return (
    <View className="mt-[18px] border-t border-primary/10 pt-3.5">
      <Text
        className="font-madefor-medium text-[12px] uppercase tracking-[1px]"
        style={{ color: muted }}
      >
        Your items
      </Text>
      <View className="mt-2.5 gap-2.5">
        {stage.items.map((item) => (
          <View key={item.id} className="flex-row items-center justify-between gap-3">
            <Text numberOfLines={1} className="flex-1 font-madefor-medium text-[14px] text-primary">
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
  const hold = stage.hold!;
  const onHold = hold.status === 'ON_HOLD';
  const tone = onHold
    ? {
        border: '#FCD34D',
        head: '#FFFBEB',
        line: '#FDE68A',
        icon: '#B45309',
        iconBg: '#FEF3C7',
        title: '#78350F',
        sub: '#92400E',
      }
    : {
        border: '#FCA5A5',
        head: '#FEF2F2',
        line: '#FECACA',
        icon: '#B91C1C',
        iconBg: '#FEE2E2',
        title: '#7F1D1D',
        sub: '#991B1B',
      };

  return (
    <View
      className="mt-4 overflow-hidden rounded-[24px] border bg-white"
      style={[cardShadow, { borderColor: tone.border }]}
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
            style={{ backgroundColor: canvas }}
          >
            <View>
              <Text className="font-madefor text-[12px]" style={{ color: muted }}>
                Original date
              </Text>
              <View className="mt-1">
                <DetailText struck>{formatDay(stage.original_expected_date) ?? '—'}</DetailText>
              </View>
            </View>
            <Icon d={trackerIcons.arrow} color={muted} size={20} />
            <View className="items-end">
              <Text className="font-madefor text-[12px]" style={{ color: muted }}>
                Revised date
              </Text>
              <Text className="mt-1 font-madefor-bold text-[15px] text-primary">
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
            style={{ backgroundColor: canvas }}
          >
            <View className="w-[47%]">
              <Text className="font-madefor text-[12px]" style={{ color: muted }}>
                Expected to resume
              </Text>
              <Text className="mt-1 font-madefor-bold text-[15px] text-primary">
                {formatDay(hold.resume_date) ?? 'To be confirmed'}
              </Text>
            </View>
            <View className="w-[47%]">
              <Text className="font-madefor text-[12px]" style={{ color: muted }}>
                Responsible team
              </Text>
              <Text className="mt-1 font-madefor-bold text-[15px] text-primary">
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
  if (!text) return null;
  return (
    <View>
      <Text
        className="font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
        style={{ color: muted }}
      >
        {label}
      </Text>
      <Text className="mt-1 font-madefor text-[14px] leading-[21px] text-primary">{text}</Text>
    </View>
  );
}

function ReadOnlyNotice() {
  return (
    <View className="mt-3.5 flex-row items-start gap-2.5 rounded-2xl border border-primary/10 bg-white p-3.5">
      <Icon d={trackerIcons.lock} color={muted} size={18} />
      <Text className="flex-1 font-madefor text-[13px] leading-[19px]" style={{ color: body }}>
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
  const done = stage.status === 'COMPLETED';
  const meta = statusMeta[stage.status];
  const caption = done
    ? `Completed${stage.completed_at ? ` · ${formatDay(stage.completed_at)}` : ''}`
    : current
      ? `${meta.label}${stage.latest_expected_date ? ` · expected ${formatDay(stage.latest_expected_date)}` : ''}`
      : stage.latest_expected_date
        ? `Expected ${formatDay(stage.latest_expected_date)}`
        : 'Date to be confirmed';
  const captionColor = current ? (stage.status === 'IN_PROGRESS' ? '#C2410C' : meta.fg) : muted;

  const content = (
    <View className="flex-row items-center justify-between gap-3">
      <View className="flex-1">
        <Text
          className="font-sora-semibold text-[15px] leading-7"
          style={{ color: !done && !current ? muted : colors.primary }}
        >
          {stage.name}
        </Text>
        <Text
          className={`text-[13px] leading-[18px] ${current ? 'font-madefor-semibold' : 'font-madefor'}`}
          style={{ color: captionColor }}
        >
          {caption}
        </Text>
      </View>
      {onPress ? <Icon d={icons.chevronRight} color={muted} size={16} /> : null}
    </View>
  );

  return (
    <View
      className="flex-row"
      accessible={!onPress}
      accessibilityLabel={`${stage.name}. ${caption}`}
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
            className="h-7 w-7 items-center justify-center rounded-full border-2 bg-white"
            style={{ borderColor: stage.status === 'IN_PROGRESS' ? colors.secondary : meta.dot }}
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
              className="h-3.5 w-3.5 rounded-full border-2 bg-white"
              style={{ borderColor: '#CFC6C2' }}
            />
          </View>
        )}
        {last ? null : (
          <View
            className="my-1 w-0.5 flex-1 rounded-full"
            style={{ backgroundColor: done ? '#86EFAC' : '#E7E0DC', minHeight: 18 }}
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
  const confirmedDay = booking.confirmed_at ? formatDay(booking.confirmed_at) : null;

  return (
    <View className="gap-5">
      {/* Centered confirmation hero */}
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: '#E5F2E8' }}
        >
          <View
            className="h-7 w-7 items-center justify-center rounded-full border-[1.8px]"
            style={{ borderColor: '#3B6E4C' }}
          >
            <Icon d={trackerIcons.check} color="#3B6E4C" size={14} />
          </View>
        </View>
        <Text className="text-center font-sora-semibold text-[26px] tracking-[-0.7px] text-primary">
          Booking confirmed<Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px]" style={{ color: muted }}>
          Your dream space is one step closer.
        </Text>

        <View className="mt-4 items-center">
          <View className="flex-row items-center gap-2">
            <Icon d={icons.armchair} color={colors.secondary} size={16} />
            <Text numberOfLines={1} className="font-sora-semibold text-[16px] text-primary">
              {project.name}
            </Text>
          </View>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: muted }}>
            {[project.lead_code, confirmedDay ? `Confirmed on ${confirmedDay}` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      {/* Payment Milestone Card */}
      <View className="rounded-[22px] border border-primary/10 bg-white p-5">
        <View className="flex-row items-center justify-between">
          <Text
            className="font-madefor-medium text-[11px] uppercase tracking-[0.8px]"
            style={{ color: muted }}
          >
            Payment status
          </Text>
          <View className="flex-row items-center gap-1.5">
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: '#2F6B43' }} />
            <Text className="font-madefor-semibold text-[12px]" style={{ color: '#2F6B43' }}>
              Booking advance
            </Text>
          </View>
        </View>

        <View className="mt-4 flex-row items-end justify-between">
          <View>
            <Text className="font-sora-semibold text-[34px] leading-[38px] tracking-[-1px]" style={{ color: '#2F6B43' }}>
              10%
            </Text>
            <Text className="mt-0.5 font-madefor-medium text-[13px]" style={{ color: body }}>
              Payment completed
            </Text>
          </View>

          <View className="items-end">
            <Text className="font-sora-semibold text-[22px] leading-[28px] tracking-[-0.6px] text-primary">
              90%
            </Text>
            <Text className="mt-0.5 font-madefor text-[13px]" style={{ color: muted }}>
              Pending
            </Text>
          </View>
        </View>

        <View className="mt-4 h-2 overflow-hidden rounded-full" style={{ backgroundColor: '#EFE7E0' }}>
          <View className="h-full rounded-full" style={{ width: '10%', backgroundColor: '#2F6B43' }} />
        </View>

        <Text className="mt-3 font-madefor text-[12px] leading-[18px]" style={{ color: muted }}>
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
        <View>
          <SectionHeading>Documents</SectionHeading>
          <View className="gap-2.5">
            {booking.documents.map((doc) => (
              <DocumentRow key={doc.id} document={doc} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function FinalMeasurementDetailsBody({
  fm,
  project,
}: {
  fm: FinalMeasurementSummary;
  project: ProjectTrackerData['project'];
}) {
  const completedDay = fm.completed_at ? formatDay(fm.completed_at) : null;
  const hasAnyDocs = fm.measurement_documents.length > 0 || fm.site_photos.length > 0;

  return (
    <View className="gap-5">
      {/* Centered completion hero + clean project info */}
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: '#E5F2E8' }}
        >
          <View
            className="h-7 w-7 items-center justify-center rounded-full border-[1.8px]"
            style={{ borderColor: '#3B6E4C' }}
          >
            <Icon d={trackerIcons.check} color="#3B6E4C" size={14} />
          </View>
        </View>
        <Text className="text-center font-sora-semibold text-[26px] tracking-[-0.7px] text-primary">
          Final measurement done<Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px]" style={{ color: muted }}>
          Your site dimensions and photos are captured.
        </Text>

        <View className="mt-4 items-center">
          <View className="flex-row items-center gap-2">
            <Icon d={icons.armchair} color={colors.secondary} size={16} />
            <Text numberOfLines={1} className="font-sora-semibold text-[16px] text-primary">
              {project.name}
            </Text>
          </View>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: muted }}>
            {[project.lead_code, completedDay ? `Completed on ${completedDay}` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      {fm.notes ? (
        <View className="rounded-[22px] border border-primary/10 bg-white p-5">
          <Text className="mb-1.5 font-madefor-medium text-[12px]" style={{ color: muted }}>
            Measurement notes
          </Text>
          <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: body }}>
            {fm.notes}
          </Text>
        </View>
      ) : null}

      {fm.measurement_documents.length > 0 ? (
        <View>
          <SectionHeading>Required documents</SectionHeading>
          <View className="gap-2.5">
            {fm.measurement_documents.map((doc) => (
              <DocumentRow key={doc.id} document={doc} />
            ))}
          </View>
        </View>
      ) : null}

      {fm.site_photos.length > 0 ? (
        <View>
          <SectionHeading>Current site photos</SectionHeading>
          <View className="gap-2.5">
            {fm.site_photos.map((doc) => (
              <DocumentRow key={doc.id} document={doc} />
            ))}
          </View>
        </View>
      ) : null}

      {!hasAnyDocs ? (
        <View className="rounded-[22px] border border-primary/10 bg-white p-5">
          <Text className="font-madefor text-[14px] leading-[20px]" style={{ color: muted }}>
            No measurement documents or site photos uploaded yet.
          </Text>
        </View>
      ) : null}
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
  const reachedDay = approval.stage_reached_at ? formatDay(approval.stage_reached_at) : null;
  const hasAnyDocs = approval.ppt_documents.length > 0 || approval.quote_documents.length > 0;

  return (
    <View className="gap-5">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: approval.approved ? '#E5F2E8' : '#FEF3C7' }}
        >
          <Icon
            d={approval.approved ? trackerIcons.check : trackerIcons.clock}
            color={approval.approved ? '#3B6E4C' : '#B45309'}
            size={22}
          />
        </View>
        <Text className="text-center font-sora-semibold text-[26px] tracking-[-0.7px] text-primary">
          {approval.approved ? 'Designs approved' : 'Ready for review'}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px]" style={{ color: muted }}>
          {approval.approved
            ? 'Your approved presentation and quotation are below.'
            : 'Review the presentation and quotation shared by your design team.'}
        </Text>

        <View className="mt-4 items-center">
          <View className="flex-row items-center gap-2">
            <Icon d={icons.armchair} color={colors.secondary} size={16} />
            <Text numberOfLines={1} className="font-sora-semibold text-[16px] text-primary">
              {project.name}
            </Text>
          </View>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: muted }}>
            {[project.lead_code, reachedDay ? `Shared on ${reachedDay}` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      {approval.ppt_documents.length > 0 ? (
        <View>
          <SectionHeading>Presentation (PPT)</SectionHeading>
          <View className="gap-2.5">
            {approval.ppt_documents.map((doc) => (
              <DocumentRow key={doc.id} document={doc} />
            ))}
          </View>
        </View>
      ) : null}

      {approval.quote_documents.length > 0 ? (
        <View>
          <SectionHeading>Quotation</SectionHeading>
          <View className="gap-2.5">
            {approval.quote_documents.map((doc) => (
              <DocumentRow key={doc.id} document={doc} />
            ))}
          </View>
        </View>
      ) : null}

      {!hasAnyDocs ? (
        <View className="rounded-[22px] border border-primary/10 bg-white p-5">
          <Text className="font-madefor text-[14px] leading-[20px]" style={{ color: muted }}>
            No presentation or quotation documents have been shared yet.
          </Text>
        </View>
      ) : null}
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
  const reachedDay = docs.stage_reached_at ? formatDay(docs.stage_reached_at) : null;
  const multiple = docs.instances.length > 1;
  const headline = reviewHeadline(docs.review, docs.approved);
  const approvedDay = docs.review?.approval ? formatDay(docs.review.approval.created_at) : null;

  return (
    <View className="gap-1">
      <View className="items-center px-2 pt-2">
        <View
          className="mb-4 h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: headline.bg }}
        >
          <Icon d={headline.icon} color={headline.tint} size={22} />
        </View>
        <Text className="text-center font-sora-semibold text-[26px] tracking-[-0.7px] text-primary">
          {headline.title}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-1.5 text-center font-madefor text-[14px] leading-[20px]" style={{ color: muted }}>
          {headline.text}
        </Text>

        <View className="mt-4 items-center">
          <View className="flex-row items-center gap-2">
            <Icon d={icons.armchair} color={colors.secondary} size={16} />
            <Text numberOfLines={1} className="font-sora-semibold text-[16px] text-primary">
              {project.name}
            </Text>
          </View>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: muted }}>
            {[
              project.lead_code,
              approvedDay ? `Approved ${approvedDay}` : reachedDay ? `Started ${reachedDay}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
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

      <ReviewActions leadId={project.lead_id} docs={docs} />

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
  return (
    <View className="flex-row items-center gap-3 rounded-[20px] border border-dashed border-primary/15 bg-white/70 px-4 py-4">
      <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: canvas }}>
        <Icon d={icon} color={muted} size={16} />
      </View>
      <Text className="flex-1 font-madefor text-[13px] leading-[19px]" style={{ color: muted }}>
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
  const filled = SELECTION_ROWS.filter((row) => instance[row.key]?.options.length).length;
  const complete = filled === SELECTION_ROWS.length;

  return (
    <View className="overflow-hidden rounded-[22px] border border-primary/10 bg-white" style={cardShadow}>
      {showTitle ? (
        <View className="flex-row items-center gap-3 border-b border-primary/5 px-4 py-3.5">
          <View
            className="h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: colors.primary }}
          >
            <Text className="font-sora-semibold text-[12px] text-white">{index + 1}</Text>
          </View>
          <Text numberOfLines={1} className="flex-1 font-sora-semibold text-[15px] text-primary">
            {instance.title}
          </Text>
          <View
            className="rounded-full px-2.5 py-1"
            style={{ backgroundColor: complete ? '#E5F2E8' : '#FEF3C7' }}
          >
            <Text
              className="font-madefor-semibold text-[11px]"
              style={{ color: complete ? '#3B6E4C' : '#B45309' }}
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
          />
        ))}
      </View>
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
}: {
  label: string;
  tint: string;
  bg: string;
  icon: string;
  group: DesignSelectionGroup | null;
  last: boolean;
}) {
  const options = group?.options ?? [];

  return (
    <View className={`flex-row gap-3 py-3.5 ${last ? '' : 'border-b border-primary/5'}`}>
      <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: bg }}>
        <Icon d={icon} color={tint} size={17} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            className="font-madefor-medium text-[11px] uppercase tracking-[0.8px]"
            style={{ color: muted }}
          >
            {label}
          </Text>
          {group?.changes_required ? (
            <ReviewTag tone="changes" />
          ) : group?.revised ? (
            <ReviewTag tone="revised" />
          ) : null}
        </View>
        {options.length > 0 ? (
          <View className="mt-1.5 flex-row flex-wrap gap-1.5">
            {options.map((option) => (
              <View key={option} className="rounded-full px-2.5 py-1" style={{ backgroundColor: canvas }}>
                <Text className="font-madefor-semibold text-[12.5px] text-primary">{option}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text className="mt-1 font-madefor text-[13px] italic" style={{ color: '#A8988F' }}>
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
  const [open, setOpen] = useState(false);
  const isImage = document.kind === 'image';

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${document.name}`}
        onPress={() => setOpen(true)}
        className="flex-row items-center gap-3 rounded-2xl border border-primary/10 bg-white px-3.5 py-3 active:opacity-80"
      >
        <FileBadge kind={document.kind} />
        <View className="flex-1">
          <Text numberOfLines={1} className="font-madefor-medium text-[13px] text-primary">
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
          style={{ backgroundColor: '#F7F4F1' }}
        >
          <Icon d={DOC_ACTION_ICONS.eye} color={colors.primary} size={16} />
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
            mimeType: document.kind === 'pdf' ? 'application/pdf' : undefined,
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
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="mt-4 min-h-[46px] flex-row items-center justify-center gap-1.5 rounded-full border border-primary/15 active:opacity-70"
    >
      <Text className="font-madefor-semibold text-[14px] text-primary">
        View all project updates
      </Text>
      <Icon d={icons.chevronRight} color={colors.primary} size={16} />
    </Pressable>
  );
}

const kindTone: Record<string, { bg: string; fg: string; icon: string }> = {
  HOLD: { bg: '#FEF3C7', fg: '#B45309', icon: trackerIcons.pause },
  DELAYED: { bg: '#FEE2E2', fg: '#B91C1C', icon: trackerIcons.clock },
  RESUMED: { bg: '#DBEAFE', fg: '#1D4ED8', icon: trackerIcons.play },
  MILESTONE: { bg: '#DCFCE7', fg: '#15803D', icon: trackerIcons.arrow },
};

/** A milestone reached: a compact row rather than a card. */
export function MilestoneRow({ update }: { update: TrackerUpdate }) {
  const tone = kindTone.MILESTONE;
  return (
    <View
      className="flex-row items-center gap-3 rounded-2xl border border-dashed px-3.5 py-3"
      style={{ borderColor: 'rgba(73,54,48,0.18)' }}
    >
      <View
        className="h-8 w-8 items-center justify-center rounded-full"
        style={{ backgroundColor: tone.bg }}
      >
        <Icon d={tone.icon} color={tone.fg} size={16} />
      </View>
      <View className="flex-1">
        <Text className="font-madefor-semibold text-[14px] text-primary">{update.title}</Text>
        <Text className="font-madefor text-[12px]" style={{ color: muted }}>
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
  const media = update.files.filter((f) => f.media_type !== 'DOCUMENT');
  const photos = media.filter((f) => f.media_type === 'PHOTO');
  const docs = update.files.filter((f) => f.media_type === 'DOCUMENT');
  const tone = kindTone[update.kind];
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
        <Text className="font-madefor text-[12px]" style={{ color: muted }}>
          {formatDateTime(update.at)}
        </Text>
      </View>
      <Text className="mt-2.5 font-sora-semibold text-[16px] leading-[22px] text-primary">
        {update.title}
      </Text>
      {update.description ? (
        <Text
          numberOfLines={compact ? 3 : undefined}
          className="mt-1.5 font-madefor text-[14px] leading-[21px]"
          style={{ color: body }}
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
                  openLink(file.url);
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
          className="mt-3 min-h-14 flex-row items-center gap-3 rounded-[14px] border border-primary/10 px-3 py-2 active:opacity-60"
        >
          <FileBadge pdf />
          <View className="flex-1">
            <Text numberOfLines={1} className="font-madefor-medium text-[14px] text-primary">
              {file.name}
            </Text>
            <Text className="font-madefor text-[12px]" style={{ color: muted }}>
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
