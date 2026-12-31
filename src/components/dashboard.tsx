import { differenceInCalendarDays, parseISO } from 'date-fns';
import { Image, type ImageSource } from 'expo-image';
import type { PropsWithChildren, ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import {
  formatDay,
  formatMonthYear,
  formatServiceOrdinal,
  StatusChip,
} from '@/components/project-tracker';
import { cardShadow, Icon, icons } from '@/components/project-ui';
import { dashboardImages, projectPhoto } from '@/constants/dashboard-images';
import { colors } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import {
  computeMilestonePayments,
  type DashboardData,
  type DashboardStage,
  type NextStage,
  type TeamMember,
} from '@/lib/dashboard-api';
import type { ClientBooking } from '@/lib/dashboard-mock';
import type { ProjectTrackerData, TrackerStage } from '@/lib/projects-api';

// Home dashboard building blocks. Read-only for the client.

export const muted = '#7A6862';
export const body = '#6B5A54';

export const dashIcons = {
  arrow: 'M5 12h14M13 6l6 6-6 6',
  calendar:
    'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  phone:
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12v3M16 13.5h.01',
  truck:
    'M2 5h12v11H2zM14 9h4l3 3v4h-7zM6.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  checklist: 'm9 11 3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  check: 'M20 6 9 17l-5-5',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  close: 'M18 6 6 18M6 6l12 12',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  sparkle: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6',
} as const;

export function Card({ children, className = '' }: PropsWithChildren<{ className?: string }>) {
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

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  const { palette } = useTheme();
  return (
    <View className="mb-3 mt-7 flex-row items-center justify-between px-1">
      <Text
        accessibilityRole="header"
        className="font-madefor-medium text-[12px] uppercase tracking-[1px]"
        style={{ color: palette.textMuted }}
      >
        {children}
      </Text>
      {action}
    </View>
  );
}

/* ----------------------------- Project tabs ------------------------------ */

/** One tab per booking; shown only when the client has two or more. Scrolls when there are many. */
export function ProjectTabs({
  bookings,
  selectedId,
  onSelect,
}: {
  bookings: ClientBooking[];
  selectedId: number;
  onSelect: (id: number) => void;
}) {
  const { palette, isDark } = useTheme();
  if (bookings.length < 2) return null;
  const fill = bookings.length === 2;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="-mx-5 mb-5"
      contentContainerStyle={{ paddingHorizontal: 20, gap: 8, flexGrow: fill ? 1 : 0 }}
      accessibilityRole="tablist"
    >
      {bookings.map((b) => {
        const active = b.id === selectedId;
        const activeBg = isDark ? '#352720' : colors.primary;
        const activeBorder = isDark ? colors.secondary : colors.primary;
        return (
          <Pressable
            key={b.id}
            onPress={() => onSelect(b.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${b.name}, booking ${b.lead_code}`}
            style={[
              active ? cardShadow : undefined,
              {
                backgroundColor: active ? activeBg : palette.surface,
                borderColor: active ? activeBorder : palette.border,
              },
            ]}
            className={`min-w-[170px] flex-row items-center gap-2.5 rounded-[18px] border py-2.5 pl-2.5 pr-4 active:opacity-80 ${fill ? 'flex-1' : ''}`}
          >
            <Image
              source={projectPhoto(b.id)}
              contentFit="cover"
              accessible={false}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                opacity: active ? 1 : 0.85,
              }}
            />
            <View className="flex-1">
              <Text
                numberOfLines={1}
                style={{ color: active ? '#FFFFFF' : palette.text }}
                className="font-sora-semibold text-[14px]"
              >
                {b.name}
              </Text>
              <View className="mt-0.5 flex-row items-center gap-1.5">
                <View
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: active ? colors.secondary : isDark ? 'rgba(245,239,234,0.35)' : '#C9C2BC' }}
                />
                <Text
                  style={{ color: active ? 'rgba(255,255,255,0.72)' : palette.textMuted }}
                  className="font-madefor text-[12px]"
                >
                  {b.lead_code}
                </Text>
              </View>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/* ---------------------------- Photo backdrop ----------------------------- */

/**
 * Interior photo filling its (overflow-hidden) parent, under a brand-brown
 * gradient so white text on top stays readable.
 */
export function PhotoBackdrop({
  source,
  strength = 1,
}: {
  source: ImageSource | number;
  strength?: number;
}) {
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
    >
      <Image
        source={source}
        contentFit="cover"
        accessible={false}
        transition={250}
        style={{ flex: 1 }}
      />
      <Svg style={{ position: 'absolute', top: 0, left: 0 }} width="100%" height="100%">
        <Defs>
          <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#241B17" stopOpacity={0.55 * strength} />
            <Stop offset="0.45" stopColor="#3A2A24" stopOpacity={Math.min(1, 0.78 * strength)} />
            <Stop offset="1" stopColor="#241B17" stopOpacity={Math.min(1, 0.94 * strength)} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#shade)" />
      </Svg>
    </View>
  );
}

/* ------------------------------ Progress ring ------------------------------ */

export function ProgressRing({
  percent,
  size = 104,
  stroke = 9,
  color = colors.secondary,
  track = 'rgba(255,255,255,0.16)',
  children,
}: PropsWithChildren<{
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
}>) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg
        width={size}
        height={size}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - clamped / 100)}
        />
      </Svg>
      {children}
    </View>
  );
}

/* --------------------------------- Hero ---------------------------------- */

export function DashboardHero({
  data,
  servicing,
  onPress,
  compact = false,
  percentOverride,
  stageNameOverride,
}: {
  data: DashboardData;
  servicing?: ProjectTrackerData['servicing'];
  onPress?: () => void;
  compact?: boolean;
  percentOverride?: number;
  stageNameOverride?: string;
}) {
  const { isDark } = useTheme();
  const isPostHandover = data.completed || data.current?.key === 'SERVICING';
  const percent =
    percentOverride ??
    (isPostHandover
      ? 100
      : Math.round((data.milestones_completed / data.milestones_total) * 100));
  const stageNo = isPostHandover ? data.milestones_total : data.milestones_completed + 1;
  const nextService = servicing?.services?.find(
    (s) => s.status !== 'completed' && s.status !== 'rejected',
  );
  const nextServiceMonth = nextService ? formatMonthYear(nextService.scheduled_for) : null;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `${data.project.name}, open project details` : undefined}
      accessibilityHint={onPress ? 'Opens project details screen' : undefined}
      style={isDark ? { borderWidth: 1, borderColor: 'rgba(245,239,234,0.16)' } : undefined}
      className={`overflow-hidden ${compact ? 'rounded-[22px]' : 'rounded-[28px]'} bg-primary ${
        onPress ? 'active:opacity-90' : ''
      }`}
    >
      <PhotoBackdrop source={projectPhoto(data.project.id)} />

      {compact ? (
        <View className="flex-row items-center gap-3.5 px-4 py-3.5">
          <ProgressRing percent={percent} size={72} stroke={6}>
            <Text
              className="font-sora-semibold text-[18px] tracking-[-0.4px] text-white"
              accessibilityLabel={`${percent} percent complete`}
            >
              {`${percent}%`}
            </Text>
            <Text className="font-madefor text-[9px] text-white/60">complete</Text>
          </ProgressRing>

          <View className="h-11 w-[1px] bg-white/15" />

          <View className="flex-1 min-w-0">
            <Text className="font-madefor text-[12px] text-white/70" numberOfLines={1}>
              {data.project.name}
            </Text>
            <Text className="mt-0.5 font-sora-semibold text-[17px] leading-[22px] text-white" numberOfLines={1}>
              {stageNameOverride ?? (data.completed ? 'Handed over' : (data.current?.name ?? '—'))}
            </Text>
            {(() => {
              const compactDate =
                data.actual_ready_date ||
                data.current?.started_at ||
                data.current?.expected_date;
              if (!compactDate) return null;
              return (
                <View className="mt-1 flex-row items-center gap-2">
                  <Text className="font-madefor text-[12px] text-white/75" numberOfLines={1}>
                    {formatDay(compactDate)}
                  </Text>
                  <View className="rounded-full bg-white/15 px-2 py-0.5">
                    <Text className="font-madefor-medium text-[10px] text-white">
                      {inDays(compactDate)}
                    </Text>
                  </View>
                </View>
              );
            })()}
          </View>

          <View className="flex-row items-center gap-1.5">
            {data.completed ? <StatusChip status="COMPLETED" onDark /> : null}
            {onPress ? <Icon d={icons.chevronRight} color="rgba(255,255,255,0.75)" size={18} /> : null}
          </View>
        </View>
      ) : (
      <View className="px-5 pb-5 pt-[22px]">
        <View className="flex-row items-center justify-between gap-3">
        <Text
          className="font-madefor-semibold text-[13px] uppercase tracking-[1px] text-white"
          style={{
            textShadowColor: 'rgba(0,0,0,0.5)',
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: 4,
          }}
        >
          {data.project.lead_code}
        </Text>
        <View className="flex-row items-center gap-2">
          {data.completed ? <StatusChip status="COMPLETED" onDark /> : null}
          {onPress ? <Icon d={icons.chevronRight} color="rgba(255,255,255,0.7)" size={18} /> : null}
        </View>
      </View>
      <Text
        accessibilityRole="header"
        className="mt-2 font-sora-semibold text-[24px] leading-[30px] tracking-[-0.5px] text-white"
      >
        {data.project.name}
      </Text>
      <Text numberOfLines={1} className="mt-1 font-madefor text-[13px] text-white/60">
        {data.project.site_address}
      </Text>

      <View className="mt-5 flex-row items-center gap-5">
        <ProgressRing percent={percent}>
          <Text
            className="font-sora-semibold text-[24px] tracking-[-0.5px] text-white"
            accessibilityLabel={`${percent} percent complete`}
          >
            {`${percent}%`}
          </Text>
          <Text className="font-madefor text-[11px] text-white/60">complete</Text>
        </ProgressRing>

        <View className="flex-1">
          <Text className="font-madefor text-[12px] text-white/60">
            {data.completed ? 'Your project' : `Stage ${stageNo} of ${data.milestones_total}`}
          </Text>
          <Text className="mt-1 font-sora-semibold text-[19px] leading-[25px] text-white">
            {data.completed ? 'Handed over' : (data.current?.name ?? '—')}
          </Text>
          {data.current?.sub_step ? (
            <View className="mt-2 flex-row items-center gap-1.5 self-start rounded-full bg-white/10 px-2.5 py-1">
              <View
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: colors.secondary }}
              />
              <Text className="font-madefor-medium text-[12px] text-white/90">
                {data.current.sub_step}
              </Text>
            </View>
          ) : null}
          {data.completed ? (
            <Text className="mt-1 font-madefor text-[13px] text-white/70">
              {`All ${data.milestones_total} milestones completed`}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Show expected installation date during Installation; otherwise actual dispatch date once ready. */}
      {data.current?.key === 'INSTALLATION' ? (
        data.current.expected_date ? (
          <View
            className="mt-5 flex-row items-center gap-3 rounded-[18px] px-4 py-3.5"
            style={{
              backgroundColor: 'rgba(23,18,16,0.58)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.16)',
            }}
          >
            <View
              className="h-10 w-10 items-center justify-center rounded-full"
              style={{ backgroundColor: colors.secondary }}
            >
              <Icon d={dashIcons.calendar} color="#FFFFFF" size={18} />
            </View>
            <View className="flex-1">
              <Text className="font-madefor-medium text-[12px] text-white/90">
                Expected Installation date
              </Text>
              <Text className="mt-0.5 font-sora-semibold text-[16px] text-white">
                {formatDay(data.current.expected_date)}
              </Text>
            </View>
            <Text className="font-madefor-medium text-[12px] text-white/90">
              {inDays(data.current.expected_date)}
            </Text>
          </View>
        ) : null
      ) : data.actual_ready_date ? (
        <View
          className="mt-5 flex-row items-center gap-3 rounded-[18px] px-4 py-3.5"
          style={{
            backgroundColor: 'rgba(23,18,16,0.58)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.16)',
          }}
        >
          <View
            className="h-10 w-10 items-center justify-center rounded-full"
            style={{ backgroundColor: colors.secondary }}
          >
            <Icon d={dashIcons.truck} color="#FFFFFF" size={19} />
          </View>
          <View className="flex-1">
            <Text className="font-madefor-medium text-[12px] text-white/90">Actual Dispatch date</Text>
            <Text className="mt-0.5 font-sora-semibold text-[16px] text-white">
              {formatDay(data.actual_ready_date)}
            </Text>
          </View>
          <Text className="font-madefor-medium text-[12px] text-white/90">
            {inDays(data.actual_ready_date)}
          </Text>
        </View>
      ) : null}

      {isPostHandover && nextService ? (
        <View
          className="mt-7 flex-row items-center gap-3 rounded-[18px] px-4 py-3.5"
          style={{
            backgroundColor: 'rgba(23,18,16,0.72)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.16)',
          }}
        >
          <View
            className="h-10 w-10 items-center justify-center rounded-full"
            style={{ backgroundColor: colors.secondary }}
          >
            <Icon d={dashIcons.calendar} color="#FFFFFF" size={18} />
          </View>
          <View className="flex-1">
            <Text className="font-madefor-medium text-[12px] text-white/90">
              {`Next: ${formatServiceOrdinal(nextService.service_no)} Service${
                nextService.service_type === 'amc' ? ' (AMC)' : ''
              }`}
            </Text>
            <Text className="mt-0.5 font-sora-semibold text-[16px] text-white">
              {nextServiceMonth ?? 'To be confirmed'}
            </Text>
          </View>
          <View
            className="rounded-full px-2.5 py-1"
            style={{
              backgroundColor: 'rgba(23,18,16,0.65)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.18)',
            }}
          >
            <Text className="font-madefor-medium text-[11px] text-white">Upcoming</Text>
          </View>
        </View>
      ) : null}
      </View>
      )}
    </Pressable>
  );
}

/** "in 12 days", "today", "2 days ago". */
export function inDays(date: string) {
  const d = differenceInCalendarDays(parseISO(date), new Date());
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return d > 0 ? `in ${d} days` : `${-d} days ago`;
}

/* ------------------------------- Timeline -------------------------------- */

export function TimelineCard({
  current,
  next,
  onOpenTracker,
}: {
  current: DashboardStage;
  next: NextStage | null;
  onOpenTracker: () => void;
}) {
  return (
    <Card className="p-[18px]">
      <TimelineRow stage={current} now last={!next} />
      {next ? <TimelineRow stage={next} /> : null}

      <Pressable
        onPress={onOpenTracker}
        accessibilityRole="button"
        accessibilityLabel="Go to tracker"
        className="mt-4 flex-row items-center justify-center gap-2 rounded-full py-3.5 active:opacity-80"
        style={{ backgroundColor: colors.secondary }}
      >
        <Text className="font-sora-semibold text-[15px] text-white">Go to Tracker</Text>
        <Icon d={dashIcons.arrow} color="#FFFFFF" size={18} />
      </Pressable>
    </Card>
  );
}

function TimelineRow({
  stage,
  now = false,
  last = false,
}: {
  stage: DashboardStage | NextStage;
  now?: boolean;
  last?: boolean;
}) {
  const { palette } = useTheme();
  const description = 'description' in stage ? stage.description : null;
  const started = 'started_at' in stage ? stage.started_at : null;
  return (
    <View className="flex-row gap-3.5">
      <View className="items-center" style={{ width: 22 }}>
        <View
          className="mt-0.5 h-[22px] w-[22px] items-center justify-center rounded-full"
          style={{ backgroundColor: now ? 'rgba(226,88,39,0.15)' : palette.surfaceMuted }}
        >
          <View
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: now ? colors.secondary : '#C9C2BC' }}
          />
        </View>
        {last ? null : (
          <View className="my-1 w-0.5 flex-1 rounded-full" style={{ backgroundColor: palette.border }} />
        )}
      </View>

      <View className={`flex-1 ${last ? '' : 'pb-5'}`}>
        <Text
          className="font-madefor-medium text-[11px] uppercase tracking-[1px]"
          style={{ color: now ? colors.secondary : palette.textMuted }}
        >
          {now ? 'Happening now' : 'Up next'}
        </Text>
        <View className="mt-1 flex-row flex-wrap items-center gap-2">
          <Text className="font-sora-semibold text-[16px]" style={{ color: palette.text }}>
            {stage.name}
          </Text>
          {now ? <StatusChip status={stage.status} /> : null}
        </View>
        {now && 'sub_step' in stage && stage.sub_step ? (
          <Text className="mt-1 font-madefor-medium text-[13px] text-secondary">
            {stage.sub_step}
          </Text>
        ) : null}
        {now && description ? (
          <Text className="mt-1.5 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
            {description}
          </Text>
        ) : null}
        <Text className="mt-1.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          {now
            ? stage.key === 'SITE_READINESS' || stage.key === 'FINAL_MEASUREMENT'
              ? `Scheduled on ${formatDay(stage.expected_date) ?? 'date to be confirmed'}`
              : stage.key === 'INSTALLATION' && started
                ? `Started ${formatDay(started)} · Expected ${formatDay(stage.expected_date) ?? 'date to be confirmed'}`
                : `Expected ${formatDay(stage.expected_date) ?? 'date to be confirmed'}`
            : stage.expected_date
              ? `${stage.key === 'SITE_READINESS' || stage.key === 'FINAL_MEASUREMENT' ? 'Scheduled on' : 'Expected'} ${formatDay(stage.expected_date)}`
              : 'Date to be confirmed'}
        </Text>
      </View>
    </View>
  );
}

/* ------------------------------- Payments -------------------------------- */

export function PaidBar({
  paid,
  total,
  dark = false,
}: {
  paid: number;
  total: number;
  dark?: boolean;
}) {
  const pct = total ? Math.min(100, (paid / total) * 100) : 0;
  return (
    <View className={`h-2 overflow-hidden rounded-full ${dark ? 'bg-white/15' : 'bg-primary/10'}`}>
      <View
        className="h-full rounded-full"
        style={{ width: `${pct}%`, backgroundColor: '#16A34A' }}
      />
    </View>
  );
}

/** Home card: paid so far against the booking value, and the latest payment. */
export function PaymentsCard({
  payments,
  stages,
  onViewAll,
}: {
  payments: DashboardData['payments'];
  stages?: TrackerStage[];
  onViewAll: () => void;
}) {
  const { palette } = useTheme();
  const hasBookingPayment = Boolean(
    payments.booking_approved || payments.paid > 0 || payments.receipts.length > 0,
  );
  const milestone = computeMilestonePayments(stages, undefined, hasBookingPayment);
  const latestMilestone = milestone?.receipts[0];
  const latestFallback = payments.receipts[0];
  const hasValue =
    payments.booking_value > 0 ||
    (milestone !== null && milestone.paidPct > 0);
  const paidPct = milestone
    ? milestone.paidPct
    : payments.booking_value > 0
      ? Math.min(100, Math.round((payments.paid / payments.booking_value) * 100))
      : 0;
  const remainingPct = milestone ? milestone.remainingPct : hasValue ? Math.max(0, 100 - paidPct) : 0;
  const latest = latestMilestone
    ? {
        label: latestMilestone.label,
        date: latestMilestone.date,
        pct: latestMilestone.percent,
      }
    : latestFallback
      ? {
          label: latestFallback.label,
          date: latestFallback.date,
          pct:
            payments.booking_value > 0
              ? Math.round((latestFallback.amount / payments.booking_value) * 100)
              : null,
        }
      : null;
  const settled = hasValue && remainingPct === 0;
  return (
    <Card className="p-[18px]">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            Paid so far
          </Text>
          <Text className="mt-1 font-sora-semibold text-[26px] tracking-[-0.5px]" style={{ color: palette.text }}>
            {hasValue ? `${paidPct}%` : '—'}
          </Text>
          {hasValue ? (
            <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
              of total payment
            </Text>
          ) : null}
        </View>
        {settled ? (
          <View
            className="self-start rounded-full px-2.5 py-1"
            style={{ backgroundColor: '#DCFCE7' }}
          >
            <Text className="font-madefor-semibold text-[12px]" style={{ color: '#15803D' }}>
              Fully paid
            </Text>
          </View>
        ) : null}
      </View>

      {hasValue ? (
        <View className="mt-4">
          <PaidBar paid={paidPct} total={100} />
          {settled ? null : (
            <Text className="mt-2 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
              {`${remainingPct}% remaining`}
            </Text>
          )}
        </View>
      ) : null}

      {latest ? (
        <View
          className="mt-4 flex-row items-center gap-3 rounded-[16px] px-3.5 py-3"
          style={{ backgroundColor: palette.surfaceMuted }}
        >
          <View
            className="h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: '#DCFCE7' }}
          >
            <Icon d={dashIcons.check} color="#15803D" size={16} />
          </View>
          <View className="flex-1">
            <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
              Latest payment
            </Text>
            <Text numberOfLines={1} className="mt-0.5 font-sora-semibold text-[14px]" style={{ color: palette.text }}>
              {latest.date ? `${latest.label} · ${formatDay(latest.date)}` : latest.label}
            </Text>
          </View>
          {latest.pct !== null ? (
            <Text className="font-sora-semibold text-[14px]" style={{ color: '#15803D' }}>
              {`+${latest.pct}%`}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Pressable
        onPress={onViewAll}
        accessibilityRole="button"
        style={{ borderColor: palette.border }}
        className="mt-4 flex-row items-center justify-center gap-1.5 rounded-full border py-3 active:opacity-70"
      >
        <Text className="font-sora-medium text-[14px]" style={{ color: palette.text }}>
          View all payments
        </Text>
        <Icon d={dashIcons.arrow} color={palette.primary} size={16} />
      </Pressable>
    </Card>
  );
}

/* ------------------------------- Prepare --------------------------------- */

export function PrepareCard({ prepare }: { prepare: NonNullable<DashboardData['prepare']> }) {
  const { palette, isDark } = useTheme();
  return (
    <View
      className="overflow-hidden rounded-[24px] border"
      style={{
        backgroundColor: isDark ? palette.surface : '#FDF1EA',
        borderColor: isDark ? palette.border : 'rgba(226, 88, 39, 0.2)',
      }}
    >
      <Image
        source={dashboardImages.livingBright}
        contentFit="cover"
        contentPosition={{ top: '55%' }}
        accessible={false}
        style={{ width: '100%', height: 130 }}
      />
      <View className="p-[18px]">
        <View className="flex-row items-center gap-3">
          <View
            className="h-10 w-10 items-center justify-center rounded-full"
            style={{ backgroundColor: colors.secondary }}
          >
            <Icon d={dashIcons.checklist} color="#FFFFFF" size={18} />
          </View>
          <View className="flex-1">
            <Text className="font-madefor-medium text-[11px] uppercase tracking-[1px] text-secondary">
              Before the next stage
            </Text>
            <Text style={{ color: palette.text }} className="mt-0.5 font-sora-semibold text-[15px]">
              {prepare.title}
            </Text>
          </View>
        </View>
        <View className="mt-3.5 gap-2.5">
          {prepare.points.map((point) => (
            <View key={point} className="flex-row items-center gap-2.5">
              <View
                style={{ backgroundColor: isDark ? palette.surfaceMuted : '#FFFFFF' }}
                className="h-5 w-5 items-center justify-center rounded-full"
              >
                <Icon d={dashIcons.check} color={colors.secondary} size={12} />
              </View>
              <Text className="flex-1 font-madefor text-[14px]" style={{ color: palette.textMuted }}>
                {point}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/* --------------------------------- Team ---------------------------------- */

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

export function TeamRow({ member, last = false }: { member: TeamMember; last?: boolean }) {
  const { isDark, palette } = useTheme();
  return (
    <View
      className="flex-row items-center gap-3.5 py-3"
      style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: palette.border }}
    >
      <View
        className="h-12 w-12 items-center justify-center rounded-full"
        style={{ backgroundColor: isDark ? palette.surfaceMuted : colors.primary }}
      >
        <Text className="font-sora-semibold text-[15px] text-white">{initials(member.name)}</Text>
      </View>
      <View className="flex-1">
        <Text className="font-sora-semibold text-[15px]" style={{ color: palette.text }}>
          {member.name}
        </Text>
        <Text className="mt-0.5 font-madefor text-[13px]" style={{ color: palette.textMuted }}>
          {`Your ${member.role}`}
        </Text>
      </View>
      {member.phone ? (
        <Pressable
          onPress={() => Linking.openURL(`tel:${member.phone}`).catch(() => undefined)}
          accessibilityRole="button"
          accessibilityLabel={`Call ${member.name}`}
          hitSlop={8}
          className="h-11 w-11 items-center justify-center rounded-full bg-secondary/10 active:opacity-70"
        >
          <Icon d={dashIcons.phone} color={colors.secondary} size={18} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function TeamCard({ team }: { team: TeamMember[] }) {
  return (
    <Card className="px-[18px] py-1.5">
      {team.map((member, i) => (
        <TeamRow key={member.role} member={member} last={i === team.length - 1} />
      ))}
    </Card>
  );
}
