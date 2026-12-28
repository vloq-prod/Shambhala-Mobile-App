import { useQueryClient } from '@tanstack/react-query';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import {
  AnimatedRow,
  NoMatches,
  SheetSearchBar,
  SortChips,
  type SortOption,
  StaffSheet,
  useSearchSort,
} from '@/components/staff-sheet';
import {
  type DashboardLead,
  formatRupees,
  type OverdueItem,
  STAGE_LABEL,
  stageGroup,
  useAvgDaysPerStage,
  useCount,
  useFranchiseLeads,
  useFranchisePerformance,
  useFranchises,
  useLeadsByFranchise,
  useOverdueList,
  useStageLeads,
  useStageWiseCounts,
  useTotalRevenue,
} from '@/lib/staff-dashboard-api';
import { useStaffUnreadCount } from '@/lib/staff-notifications-api';
import { staffAccents, type StaffTheme, useStaffTheme, withAlpha } from '@/lib/staff-theme';
import { useTheme } from '@/providers/theme-provider';
import type { User } from '@/store/auth-slice';

// Super-admin / auditor dashboard: the web CRM's SuperAdminDashboard for mobile.
// Monochrome card UI (soft grey canvas, white cards, black accent). With
// EXPO_PUBLIC_USE_DB_THEME=true the black becomes the vendor's DB theme colour.

const WEEK_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_LABELS = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'];
const YEAR_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

type Period = 'week' | 'month' | 'year';
const PERIOD_LABEL: Record<Period, string> = {
  week: 'This week',
  month: 'This month',
  year: 'This year',
};
const PERIOD_UNIT: Record<Period, string> = { week: 'day', month: 'week', year: 'month' };

type Sheet =
  | { kind: 'overdue'; which: 'installations' | 'production' }
  | { kind: 'franchise'; id: number; name: string }
  | { kind: 'stage'; tag: string };

const userTypeName = (user: User) =>
  String((user.user_type as { user_type?: string })?.user_type ?? '');

export function isDashboardUser(user: User | null | undefined) {
  if (!user) return false;
  const type = userTypeName(user).toLowerCase();
  return type === 'super-admin' || type === 'auditor';
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

// Lucide-style glyphs (24×24, stroke).
const glyphs = {
  arrowUpRight: 'M7 17 17 7M7 7h10v10',
  sliders: 'M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  chevronDown: 'm6 9 6 6 6-6',
  chevronRight: 'm9 18 6-6-6-6',
  trendUp: 'M22 7 13.5 15.5 8.5 10.5 2 17M16 7h6v6',
  trendDown: 'M22 17 13.5 8.5 8.5 13.5 2 7M16 17h6v-6',
} as const;

function Glyph({ d, color, size = 18 }: { d: string; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d={d} stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function StaffDashboard({ user }: { user: User }) {
  const t = useStaffTheme();
  const { toggleDark } = useTheme();
  const franchiseSheet = useRef<BottomSheetModal>(null);
  const padding = useTabScreenPadding();
  const queryClient = useQueryClient();
  const vendorId = user.vendor_id;
  const [franchiseId, setFranchiseId] = useState<number | undefined>();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const franchises = useFranchises(vendorId);
  const { data: unread } = useStaffUnreadCount(vendorId, user.id);
  const franchiseName = franchises.data?.find((f) => f.id === franchiseId)?.franchise_name;

  const refresh = () => {
    setRefreshing(true);
    void queryClient
      .invalidateQueries({ queryKey: ['sa-dashboard'] })
      .finally(() => setRefreshing(false));
  };

  return (
    <View className="flex-1" style={{ backgroundColor: t.background }}>
      <ScrollView
        {...tabScrollProps}
        contentContainerStyle={{ ...padding, paddingHorizontal: 16 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.textMuted} />
        }
      >
        {/* Header: avatar + greeting, grouped icon buttons */}
        <View className="mb-6 flex-row items-center justify-between">
          <View className="flex-1 flex-row items-center pr-3">
            <View
              className="mr-3 h-12 w-12 items-center justify-center rounded-2xl"
              style={{ backgroundColor: t.brand }}
            >
              <Text className="font-sora-semibold text-[16px]" style={{ color: t.brandText }}>
                {initials(user.user_name) || 'U'}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="font-madefor text-[13px]" style={{ color: t.textMuted }}>
                👋 {greeting()}
              </Text>
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                className="font-sora-semibold text-[22px] tracking-[-0.6px]"
                style={{ color: t.text }}
              >
                {user.user_name}
              </Text>
            </View>
          </View>
          <View className="flex-row rounded-full p-1" style={{ backgroundColor: t.surface }}>
            <IconButton
              t={t}
              d={t.isDark ? glyphs.sun : glyphs.moon}
              label={t.isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onPress={toggleDark}
            />
            <IconButton
              t={t}
              d={glyphs.bell}
              label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
              dot={!!unread}
              onPress={() => router.push('/home/notifications')}
            />
          </View>
        </View>

        {/* Overview title + franchise dropdown */}
        <View className="mb-3 flex-row items-center justify-between px-0.5">
          <View className="flex-1 pr-3">
            <Text className="font-sora-semibold text-[17px]" style={{ color: t.text }}>
              {user.vendor?.vendor_name ? `${user.vendor.vendor_name} Overview` : 'Overview'}
            </Text>
            <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: t.textMuted }}>
              {franchiseName ? 'Franchise view' : 'All franchises'}
            </Text>
          </View>
          <Pill
            t={t}
            label={franchiseName ?? 'Overall'}
            accessibilityLabel={`Franchise: ${franchiseName ?? 'Overall'}. Change`}
            chevron
            large
            onPress={() => franchiseSheet.current?.present()}
          />
        </View>

        <Section index={0}>
          <KpiGrid t={t} vendorId={vendorId} franchiseId={franchiseId} />
        </Section>

        <Section index={1}>
          <PerformanceChartCard t={t} vendorId={vendorId} franchiseId={franchiseId} />
        </Section>

        <Section index={2}>
          <OverdueSection
            t={t}
            vendorId={vendorId}
            onOverdue={(which) => setSheet({ kind: 'overdue', which })}
          />
        </Section>

        <Section index={3}>
          <PipelineCard
            t={t}
            vendorId={vendorId}
            franchiseId={franchiseId}
            onStage={(tag) => setSheet({ kind: 'stage', tag })}
          />
        </Section>

        <Section index={4}>
          <PerformanceTable t={t} vendorId={vendorId} />
        </Section>

        <Section index={5}>
          <AvgDaysCard t={t} vendorId={vendorId} franchiseId={franchiseId} />
        </Section>

        <Section index={6}>
          <LeadsByFranchiseCard
            t={t}
            vendorId={vendorId}
            onFranchise={(id, name) => setSheet({ kind: 'franchise', id, name })}
          />
        </Section>
      </ScrollView>

      <DashboardSheet
        t={t}
        sheet={sheet}
        vendorId={vendorId}
        franchiseId={franchiseId}
        onClose={() => setSheet(null)}
      />

      <FranchiseSheet
        sheetRef={franchiseSheet}
        t={t}
        franchises={franchises.data ?? []}
        loading={franchises.isPending}
        value={franchiseId}
        onChange={(id) => {
          setFranchiseId(id);
          franchiseSheet.current?.dismiss();
        }}
      />
    </View>
  );
}

/** Non-dashboard staff roles: a calm placeholder in the staff theme. */
export function StaffHomePlaceholder({ user }: { user: User }) {
  const t = useStaffTheme();
  const padding = useTabScreenPadding();
  return (
    <View className="flex-1" style={{ backgroundColor: t.background }}>
      <ScrollView {...tabScrollProps} contentContainerStyle={{ ...padding, paddingHorizontal: 16 }}>
        <Text className="font-madefor text-[13px]" style={{ color: t.textMuted }}>
          👋 {greeting()}
        </Text>
        <Text
          className="font-sora-semibold text-[22px] tracking-[-0.6px]"
          style={{ color: t.text }}
        >
          {user.user_name}
        </Text>
        <Card t={t} style={{ marginTop: 24 }}>
          <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: t.textMuted }}>
            Your dashboard for this role is coming soon. Meanwhile, use the CRM on the web.
          </Text>
        </Card>
      </ScrollView>
    </View>
  );
}

// ─── Building blocks ────────────────────────────────────────────────────────

function IconButton({
  t,
  d,
  label,
  onPress,
  filled,
  bordered,
  dot,
}: {
  t: StaffTheme;
  d: string;
  label: string;
  onPress?: () => void;
  filled?: boolean;
  bordered?: boolean;
  dot?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <View
        className="h-11 w-11 items-center justify-center rounded-full"
        style={{
          backgroundColor: filled ? t.brand : t.surface,
          borderWidth: bordered ? 1 : 0,
          borderColor: t.border,
        }}
      >
        <Glyph d={d} color={filled ? t.brandText : t.text} />
        {dot ? (
          <View
            className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full"
            style={{ backgroundColor: staffAccents.rose }}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

function Section({ index, children }: { index: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(420).delay(60 * index)}
      layout={reduced ? undefined : LinearTransition.duration(240)}
      className="mb-3"
    >
      {children}
    </Animated.View>
  );
}

function Card({ t, children, style }: { t: StaffTheme; children: ReactNode; style?: object }) {
  return (
    <View
      className="rounded-[22px] p-4"
      style={[
        {
          backgroundColor: t.surface,
          borderWidth: t.isDark ? 1 : 0,
          borderColor: t.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

function CardHeader({
  t,
  title,
  subtitle,
  right,
}: {
  t: StaffTheme;
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <View className="mb-3 flex-row items-center justify-between">
      <View className="flex-1 pr-2">
        <Text
          className="font-sora-semibold text-[16px] tracking-[-0.3px]"
          style={{ color: t.text }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: t.textMuted }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/** Outlined pill like "6 months ⌄" / "12 leads". */
function Pill({
  t,
  label,
  onPress,
  chevron,
  large,
  accessibilityLabel,
}: {
  t: StaffTheme;
  label: string;
  onPress?: () => void;
  chevron?: boolean;
  large?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      hitSlop={4}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <View
        className={`flex-row items-center rounded-full ${large ? 'h-11 pl-4 pr-3' : 'border px-3 py-1.5'}`}
        style={{ borderColor: t.border, backgroundColor: t.surface, maxWidth: 190 }}
      >
        <Text
          numberOfLines={1}
          className={`shrink font-madefor-semibold ${large ? 'text-[14px]' : 'text-[12px]'}`}
          style={{ color: t.text }}
        >
          {label}
        </Text>
        {chevron ? (
          <View className="ml-1.5">
            <Glyph d={glyphs.chevronDown} color={t.text} size={large ? 16 : 13} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Green / red change pill like "+10.5%". */
function ChangePill({ t, pct }: { t: StaffTheme; pct: number }) {
  const up = pct >= 0;
  const color = up ? '#16A34A' : '#DC2626';
  return (
    <View
      className="rounded-md px-1.5 py-0.5"
      style={{ backgroundColor: withAlpha(color, t.isDark ? 0.22 : 0.1) }}
    >
      <Text
        className="font-madefor-semibold text-[12px]"
        style={{ color: t.isDark ? (up ? '#4ADE80' : '#F87171') : color }}
      >
        {up ? '+' : '−'}
        {Math.abs(pct) >= 1000 ? '999+' : Math.abs(pct).toFixed(1)}%
      </Text>
    </View>
  );
}

function Loading({ t, height = 120 }: { t: StaffTheme; height?: number }) {
  return (
    <View style={{ height }} className="items-center justify-center">
      <ActivityIndicator color={t.textMuted} />
    </View>
  );
}

function Empty({ t, text }: { t: StaffTheme; text: string }) {
  return (
    <View className="items-center py-8">
      <Text className="font-madefor text-[13px]" style={{ color: t.textMuted }}>
        {text}
      </Text>
    </View>
  );
}

function useWidth() {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  return { width, onLayout };
}

// ─── KPI grid ───────────────────────────────────────────────────────────────

function KpiGrid({
  t,
  vendorId,
  franchiseId,
}: {
  t: StaffTheme;
  vendorId: number;
  franchiseId?: number;
}) {
  const revenue = useTotalRevenue(vendorId, franchiseId);
  const franchisees = useCount('/active-franchisee-count', vendorId);
  const leads = useCount('/leads-this-month', vendorId);

  const r = revenue.data;
  const pct =
    r && r.lastSixMonthsAvg
      ? ((r.thisMonthTotal - r.lastSixMonthsAvg) / r.lastSixMonthsAvg) * 100
      : null;

  return (
    <View className="gap-3">
      <View className="flex-row gap-3">
        <Kpi
          t={t}
          label="Revenue"
          value={r ? formatRupees(r.thisMonthTotal) : undefined}
          footer={
            pct !== null ? (
              <FooterChange t={t} pct={pct} text="vs. 6-mo avg" />
            ) : (
              <FooterText t={t} text="This month" />
            )
          }
        />
        <Kpi
          t={t}
          label="Total revenue"
          value={r ? formatRupees(r.overall) : undefined}
          footer={
            <FooterText t={t} text={r ? `${formatRupees(r.thisYearTotal)} this year` : ' '} />
          }
        />
      </View>
      <View className="flex-row gap-3">
        <Kpi
          t={t}
          label="New leads"
          value={leads.data?.count?.toLocaleString('en-IN')}
          footer={<FooterText t={t} text="This month" />}
        />
        <Kpi
          t={t}
          label="Franchisees"
          value={franchisees.data?.count?.toLocaleString('en-IN')}
          footer={<FooterText t={t} text="Active now" />}
        />
      </View>
    </View>
  );
}

function FooterText({ t, text }: { t: StaffTheme; text: string }) {
  return (
    <Text numberOfLines={1} className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
      {text}
    </Text>
  );
}

function FooterChange({ t, pct, text }: { t: StaffTheme; pct: number; text: string }) {
  return (
    <View className="flex-row items-center">
      <ChangePill t={t} pct={pct} />
      <Text
        numberOfLines={1}
        className="ml-1.5 flex-1 font-madefor text-[12px]"
        style={{ color: t.textMuted }}
      >
        {text}
      </Text>
    </View>
  );
}

function OverdueSection({
  t,
  vendorId,
  onOverdue,
}: {
  t: StaffTheme;
  vendorId: number;
  onOverdue: (which: 'installations' | 'production') => void;
}) {
  const installations = useCount('/overdue-projects-count', vendorId);
  const production = useCount('/overdue-production-count', vendorId);
  return (
    <OverdueCard
      t={t}
      installations={installations.data?.count}
      production={production.data?.count}
      onOpen={onOverdue}
    />
  );
}

function StatusPill({ t, ok, text }: { t: StaffTheme; ok: boolean; text: string }) {
  const color = ok ? '#16A34A' : '#DC2626';
  return (
    <View
      className="flex-row items-center rounded-full px-2.5 py-1"
      style={{ backgroundColor: withAlpha(color, t.isDark ? 0.22 : 0.1) }}
    >
      <View
        className="mr-1.5 h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: t.isDark ? (ok ? '#4ADE80' : '#F87171') : color }}
      />
      <Text
        className="font-madefor-semibold text-[12px]"
        style={{ color: t.isDark ? (ok ? '#4ADE80' : '#F87171') : color }}
      >
        {text}
      </Text>
    </View>
  );
}

/** One wide card: overdue installations | overdue production, each opens its list. */
function OverdueCard({
  t,
  installations,
  production,
  onOpen,
}: {
  t: StaffTheme;
  installations?: number;
  production?: number;
  onOpen: (which: 'installations' | 'production') => void;
}) {
  const loaded = installations !== undefined && production !== undefined;
  const total = (installations ?? 0) + (production ?? 0);

  const half = (which: 'installations' | 'production', label: string, count?: number) => {
    const hot = (count ?? 0) > 0;
    return (
      <Pressable
        onPress={() => onOpen(which)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${count ?? 'loading'}. View list`}
        className="flex-1"
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <View>
          <Text className="font-madefor text-[13px]" style={{ color: t.textMuted }}>
            {label}
          </Text>
          {count === undefined ? (
            <View className="h-[38px] items-start justify-center">
              <ActivityIndicator color={t.textMuted} />
            </View>
          ) : (
            <View className="mt-1 flex-row items-center">
              <Text
                className="font-sora-semibold text-[26px] tracking-[-0.8px]"
                style={{ color: t.text }}
              >
                {count.toLocaleString('en-IN')}
              </Text>
              {hot ? (
                <View
                  className="ml-2 h-2 w-2 rounded-full"
                  style={{ backgroundColor: '#DC2626' }}
                />
              ) : null}
            </View>
          )}
          <View className="mt-1.5 flex-row items-center">
            <Text className="font-madefor-medium text-[12px]" style={{ color: t.text }}>
              View list
            </Text>
            <Glyph d={glyphs.chevronRight} color={t.text} size={13} />
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View
      className="rounded-[22px] p-4"
      style={{ backgroundColor: t.surface, borderWidth: t.isDark ? 1 : 0, borderColor: t.border }}
    >
      <View className="mb-3 flex-row items-center justify-between">
        <Text
          className="font-sora-semibold text-[16px] tracking-[-0.3px]"
          style={{ color: t.text }}
        >
          Overdue
        </Text>
        {loaded ? (
          <StatusPill
            t={t}
            ok={total === 0}
            text={total === 0 ? 'All on time' : `${total} need attention`}
          />
        ) : null}
      </View>
      <View className="flex-row">
        {half('installations', 'Installations', installations)}
        <View className="mx-4 w-px" style={{ backgroundColor: t.border }} />
        {half('production', 'Production', production)}
      </View>
    </View>
  );
}

function Kpi({
  t,
  label,
  value,
  footer,
  onPress,
}: {
  t: StaffTheme;
  label: string;
  value?: string;
  footer: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${label}: ${value ?? 'loading'}`}
      className="flex-1"
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <View
        className="grow rounded-[22px] p-4"
        style={{ backgroundColor: t.surface, borderWidth: t.isDark ? 1 : 0, borderColor: t.border }}
      >
        <View className="flex-row items-start justify-between">
          <Text
            numberOfLines={1}
            className="flex-1 pr-1 font-madefor text-[13px]"
            style={{ color: t.textMuted }}
          >
            {label}
          </Text>
          <View
            className="h-8 w-8 items-center justify-center rounded-xl border"
            style={{ borderColor: t.border }}
          >
            <Glyph d={glyphs.arrowUpRight} color={t.text} size={15} />
          </View>
        </View>
        {value === undefined ? (
          <View className="h-[38px] justify-center items-start">
            <ActivityIndicator color={t.textMuted} />
          </View>
        ) : (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            className="mt-1 font-sora-semibold text-[26px] tracking-[-0.8px]"
            style={{ color: t.text }}
          >
            {value}
          </Text>
        )}
        <View className="mt-2">{footer}</View>
      </View>
    </Pressable>
  );
}

// ─── Performance (revenue bar chart) ────────────────────────────────────────

function currentIndex(period: Period) {
  const now = new Date();
  if (period === 'week') return (now.getDay() + 6) % 7;
  if (period === 'month') return Math.min(3, Math.floor((now.getDate() - 1) / 7));
  return now.getMonth();
}

// Revenue is one series, so one hue (slot 1 of the chart palette).
const REVENUE_HUE = { light: '#257de0', dark: '#338ced' };
const CHART_GLYPH = 'M3 3v16a2 2 0 0 0 2 2h16M7 16V11M12 16V7M17 16v-3';

function PerformanceChartCard({
  t,
  vendorId,
  franchiseId,
}: {
  t: StaffTheme;
  vendorId: number;
  franchiseId?: number;
}) {
  const reduced = useReducedMotion();
  const [period, setPeriod] = useState<Period>('year');
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const { data, isPending } = useTotalRevenue(vendorId, franchiseId);
  const hue = t.isDark ? REVENUE_HUE.dark : REVENUE_HUE.light;
  const tint = withAlpha(hue, t.isDark ? 0.2 : 0.1);

  const { values, labels, total } = useMemo(() => {
    if (period === 'week')
      return {
        values: data?.thisWeekArray ?? [],
        labels: WEEK_LABELS,
        total: data?.thisWeekTotal ?? 0,
      };
    if (period === 'month')
      return {
        values: data?.thisMonthArray ?? [],
        labels: MONTH_LABELS,
        total: data?.thisMonthTotal ?? 0,
      };
    return {
      values: data?.thisYearArray ?? [],
      labels: YEAR_LABELS,
      total: data?.thisYearTotal ?? 0,
    };
  }, [data, period]);

  const sel = selected !== null && selected < values.length ? selected : null;
  const cur = Math.min(currentIndex(period), Math.max(0, values.length - 1));
  const prev = cur > 0 ? values[cur - 1] : 0;
  const trend = prev ? ((values[cur] - prev) / prev) * 100 : null;
  const unit = PERIOD_UNIT[period];

  // Up to now only: future periods are always 0 and would drag the average down.
  const soFar = values.slice(0, cur + 1);
  const active = soFar.filter((v) => v > 0);
  const bestIdx = soFar.length ? soFar.indexOf(Math.max(...soFar)) : -1;
  const best = bestIdx >= 0 && soFar[bestIdx] > 0 ? bestIdx : -1;
  const average = active.length ? active.reduce((sum, v) => sum + v, 0) / active.length : 0;

  return (
    <Card t={t} style={{ zIndex: 10 }}>
      <View className="mb-3 flex-row items-center">
        <View
          className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: tint }}
        >
          <Glyph d={CHART_GLYPH} color={hue} size={19} />
        </View>
        <View className="flex-1 pr-2">
          <Text
            className="font-sora-semibold text-[16px] tracking-[-0.3px]"
            style={{ color: t.text }}
          >
            Revenue Overview
          </Text>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: t.textMuted }}>
            Collected per {unit}
          </Text>
        </View>
        <Pill t={t} label={PERIOD_LABEL[period]} chevron onPress={() => setMenuOpen((v) => !v)} />
      </View>

      {menuOpen ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(140)}
          exiting={reduced ? undefined : FadeOut.duration(100)}
          className="absolute right-4 top-16 z-20 w-40 rounded-2xl border p-1"
          style={{
            backgroundColor: t.surface,
            borderColor: t.border,
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          }}
        >
          {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
            <Pressable
              key={p}
              onPress={() => {
                setPeriod(p);
                setSelected(null);
                setMenuOpen(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: p === period }}
            >
              <View
                className="flex-row items-center justify-between rounded-xl px-3 py-2.5"
                style={{ backgroundColor: p === period ? tint : 'transparent' }}
              >
                <Text className="font-madefor-medium text-[13px]" style={{ color: t.text }}>
                  {PERIOD_LABEL[p]}
                </Text>
                {p === period ? (
                  <View className="h-2 w-2 rounded-full" style={{ backgroundColor: hue }} />
                ) : null}
              </View>
            </Pressable>
          ))}
        </Animated.View>
      ) : null}

      {/* Headline: the whole period, or the tapped bar */}
      <View className="mb-1 flex-row items-center">
        <Text
          className="font-sora-semibold text-[26px] tracking-[-0.8px]"
          style={{ color: t.text }}
        >
          {formatRupees(sel !== null ? values[sel] : total)}
        </Text>
        {sel === null && trend !== null ? (
          <View className="ml-2">
            <ChangePill t={t} pct={trend} />
          </View>
        ) : null}
      </View>
      <Text className="mb-3 font-madefor text-[12px]" style={{ color: t.textMuted }}>
        {sel !== null
          ? `${labels[sel]} · tap again to clear`
          : trend !== null
            ? `${PERIOD_LABEL[period]} · ${labels[cur]} vs ${labels[cur - 1]}`
            : `${PERIOD_LABEL[period]} · nothing in ${cur > 0 ? labels[cur - 1] : `the last ${unit}`} to compare`}
      </Text>

      {isPending ? (
        <Loading t={t} height={CHART_H} />
      ) : (
        <View
          className="rounded-2xl px-2 pb-1 pt-3"
          style={{ backgroundColor: withAlpha(hue, t.isDark ? 0.08 : 0.04) }}
        >
          <BarChart
            t={t}
            values={values}
            labels={labels}
            selected={sel}
            current={cur}
            color={hue}
            track={tint}
            onSelect={setSelected}
          />
        </View>
      )}

      {/* Summary tiles */}
      <View className="mt-3 flex-row gap-2">
        <StatTile
          t={t}
          label={`Best ${unit}`}
          value={best >= 0 ? formatRupees(soFar[best]) : '—'}
          hint={best >= 0 ? labels[best] : 'No revenue yet'}
          tint={tint}
          dot={hue}
        />
        <StatTile
          t={t}
          label="Average"
          value={average ? formatRupees(average) : '—'}
          hint={`per active ${unit}`}
          tint={t.muted}
        />
        <StatTile
          t={t}
          label="Active"
          value={`${active.length}/${soFar.length || values.length}`}
          hint="with revenue"
          tint={t.muted}
        />
      </View>
    </Card>
  );
}

function StatTile({
  t,
  label,
  value,
  hint,
  tint,
  dot,
}: {
  t: StaffTheme;
  label: string;
  value: string;
  hint: string;
  tint: string;
  dot?: string;
}) {
  return (
    <View className="flex-1 rounded-2xl px-3 py-2.5" style={{ backgroundColor: tint }}>
      <View className="flex-row items-center">
        {dot ? (
          <View className="mr-1.5 h-2 w-2 rounded-full" style={{ backgroundColor: dot }} />
        ) : null}
        <Text numberOfLines={1} className="font-madefor text-[11px]" style={{ color: t.textMuted }}>
          {label}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        className="mt-1 font-sora-semibold text-[15px]"
        style={{ color: t.text }}
      >
        {value}
      </Text>
      <Text
        numberOfLines={1}
        className="mt-0.5 font-madefor text-[11px]"
        style={{ color: t.textMuted }}
      >
        {hint}
      </Text>
    </View>
  );
}

const CHART_H = 180;
const PAD_L = 36;
const PAD_B = 22;
const PAD_T = 8;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

function shortRupees(v: number) {
  if (v >= 10_000_000) return `${+(v / 10_000_000).toFixed(1)}Cr`;
  if (v >= 100_000) return `${+(v / 100_000).toFixed(1)}L`;
  if (v >= 1_000) return `${+(v / 1_000).toFixed(0)}K`;
  return `${Math.round(v)}`;
}

/** Bar with only the top corners rounded, anchored to the baseline. */
function topRoundedBar(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

function BarChart({
  t,
  values,
  labels,
  selected,
  current,
  color,
  track,
  onSelect,
}: {
  t: StaffTheme;
  values: number[];
  labels: string[];
  selected: number | null;
  current: number;
  color: string;
  track: string;
  onSelect: (i: number | null) => void;
}) {
  const { width, onLayout } = useWidth();
  const n = values.length;
  const max = niceMax(Math.max(0, ...values));
  const plotW = Math.max(0, width - PAD_L);
  const plotH = CHART_H - PAD_B - PAD_T;
  const slot = n ? plotW / n : 0;
  const barW = Math.min(24, slot * 0.62);
  const y = (v: number) => PAD_T + plotH - (v / max) * plotH;
  const ticks = [0, 0.5, 1];
  const labelEvery = n > 8 ? 2 : 1;

  const pick = (locX: number) => {
    if (!n || slot <= 0) return;
    const i = Math.min(n - 1, Math.max(0, Math.floor((locX - PAD_L) / slot)));
    onSelect(i === selected ? null : i);
  };

  return (
    <View onLayout={onLayout} style={{ height: CHART_H }}>
      {width > 0 ? (
        <Pressable
          onPress={(e) => pick(e.nativeEvent.locationX)}
          accessibilityRole="adjustable"
          accessibilityLabel="Revenue chart. Tap a bar to see its value."
          accessibilityValue={{
            text: values.map((v, i) => `${labels[i]} ${formatRupees(v)}`).join(', '),
          }}
        >
          <Svg width={width} height={CHART_H}>
            {ticks.map((f) => (
              <Line
                key={f}
                x1={PAD_L}
                x2={width}
                y1={y(max * f)}
                y2={y(max * f)}
                stroke={t.border}
                strokeDasharray={f === 0 ? undefined : '3 4'}
              />
            ))}
            {ticks.map((f) => (
              <SvgText
                key={`l${f}`}
                x={PAD_L - 8}
                y={y(max * f) + 3.5}
                fontSize={10}
                fill={t.textMuted}
                textAnchor="end"
              >
                {shortRupees(max * f)}
              </SvgText>
            ))}
            {values.map((v, i) => {
              const bx = PAD_L + i * slot + (slot - barW) / 2;
              const future = i > current;
              // Empty-but-past periods get a soft stub; future periods stay blank.
              if (v <= 0) {
                return future ? null : (
                  <Path key={i} d={topRoundedBar(bx, PAD_T + plotH - 4, barW, 4, 2)} fill={track} />
                );
              }
              const h = Math.max(4, (v / max) * plotH);
              const dim = selected !== null && selected !== i;
              return (
                <Path
                  key={i}
                  d={topRoundedBar(bx, PAD_T + plotH - h, barW, h, 6)}
                  fill={dim ? track : color}
                />
              );
            })}
            {labels.slice(0, n).map((l, i) =>
              i % labelEvery === 0 || i === selected || i === current ? (
                <SvgText
                  key={l}
                  x={PAD_L + i * slot + slot / 2}
                  y={CHART_H - 5}
                  fontSize={10}
                  fill={i === selected || i === current ? t.text : t.textMuted}
                  fontWeight={i === selected || i === current ? '600' : '400'}
                  textAnchor="middle"
                >
                  {l}
                </SvgText>
              ) : null,
            )}
          </Svg>
        </Pressable>
      ) : null}
    </View>
  );
}

// ─── Pipeline (stage-wise counts) ───────────────────────────────────────────

const GROUP_ORDER = ['Leads', 'Project', 'Production', 'Execution'] as const;
type StageGroup = (typeof GROUP_ORDER)[number];

// One hue per phase (marks only; text stays in text colours). Light / dark steps
// from the validated chart palette.
const GROUP_META: Record<StageGroup, { light: string; dark: string; glyph: string; span: string }> =
  {
    Leads: {
      light: '#257de0',
      dark: '#338ced',
      glyph:
        'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
      span: 'Leads → Booking',
    },
    Project: {
      light: '#6a4ce2',
      dark: '#9887ef',
      glyph:
        'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2ZM14 2v6h6M9 15l2 2 4-4',
      span: 'FM → Approval',
    },
    Production: {
      light: '#f2a600',
      dark: '#d28e05',
      glyph:
        'M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM17 18h1M12 18h1M7 18h1',
      span: 'Tech Check → RTD',
    },
    Execution: {
      light: '#008a17',
      dark: '#0aac23',
      glyph:
        'M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
      span: 'Site Ready → Completed',
    },
  };

const groupColor = (t: StaffTheme, g: StageGroup) =>
  t.isDark ? GROUP_META[g].dark : GROUP_META[g].light;

function PipelineCard({
  t,
  vendorId,
  franchiseId,
  onStage,
}: {
  t: StaffTheme;
  vendorId: number;
  franchiseId?: number;
  onStage: (tag: string) => void;
}) {
  const { data, isPending } = useStageWiseCounts(vendorId, franchiseId);
  const groups = useMemo(() => {
    const rows = (data ?? [])
      .slice()
      .sort((a, b) => Number(a.tag.replace(/\D/g, '')) - Number(b.tag.replace(/\D/g, '')));
    return GROUP_ORDER.map((name) => {
      const stages = rows.filter((r) => stageGroup(r.tag) === name);
      return { name, stages, total: stages.reduce((sum, r) => sum + r.count, 0) };
    }).filter((g) => g.stages.length);
  }, [data]);
  const total = groups.reduce((sum, g) => sum + g.total, 0);
  // Start with the busiest phase open.
  const busiest = groups.reduce<StageGroup | null>(
    (best, g) =>
      !best || g.total > (groups.find((x) => x.name === best)?.total ?? 0) ? g.name : best,
    null,
  );
  const [open, setOpen] = useState<StageGroup | null | undefined>(undefined);
  const openGroup = open === undefined ? busiest : open;

  return (
    <Card t={t}>
      <CardHeader
        t={t}
        title="Pipeline"
        subtitle="Leads in each phase · tap a stage for its leads"
        right={<Pill t={t} label={`${total.toLocaleString('en-IN')} leads`} />}
      />
      {isPending ? (
        <Loading t={t} />
      ) : !total ? (
        <Empty t={t} text="No leads in the pipeline." />
      ) : (
        <>
          {/* Share of the pipeline by phase: 2px surface gap between segments */}
          <View className="h-3 flex-row overflow-hidden rounded-full" style={{ gap: 2 }}>
            {groups.map((g) =>
              g.total ? (
                <View
                  key={g.name}
                  style={{ flex: g.total, backgroundColor: groupColor(t, g.name) }}
                />
              ) : null,
            )}
          </View>
          <View className="mb-2 mt-3 flex-row flex-wrap" style={{ rowGap: 6, columnGap: 14 }}>
            {groups.map((g) => (
              <View key={g.name} className="flex-row items-center">
                <View
                  className="mr-1.5 h-2.5 w-2.5 rounded-[3px]"
                  style={{ backgroundColor: groupColor(t, g.name) }}
                />
                <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
                  {g.name}{' '}
                  <Text className="font-madefor-semibold" style={{ color: t.text }}>
                    {Math.round((g.total / total) * 100)}%
                  </Text>
                </Text>
              </View>
            ))}
          </View>

          {groups.map((g) => (
            <PipelineGroup
              key={g.name}
              t={t}
              name={g.name}
              stages={g.stages}
              total={g.total}
              share={g.total / total}
              open={openGroup === g.name}
              onToggle={() => setOpen(openGroup === g.name ? null : g.name)}
              onStage={onStage}
            />
          ))}
        </>
      )}
    </Card>
  );
}

function PipelineGroup({
  t,
  name,
  stages,
  total,
  share,
  open,
  onToggle,
  onStage,
}: {
  t: StaffTheme;
  name: StageGroup;
  stages: { tag: string; count: number }[];
  total: number;
  share: number;
  open: boolean;
  onToggle: () => void;
  onStage: (tag: string) => void;
}) {
  const reduced = useReducedMotion();
  const color = groupColor(t, name);
  const tint = withAlpha(color, t.isDark ? 0.2 : 0.1);
  const max = Math.max(1, ...stages.map((s) => s.count));
  const rotation = useSharedValue(open ? 180 : 0);

  useEffect(() => {
    rotation.value = reduced ? (open ? 180 : 0) : withTiming(open ? 180 : 0, { duration: 220 });
  }, [open, reduced, rotation]);

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Animated.View
      layout={reduced ? undefined : LinearTransition.duration(240)}
      className="mt-2 overflow-hidden rounded-2xl"
      style={{ backgroundColor: open ? tint : t.muted }}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${name}: ${total} leads, ${Math.round(share * 100)} percent. ${open ? 'Collapse' : 'Expand'}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        <View className="flex-row items-center px-3 py-3">
          <View
            className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: open ? t.surface : tint }}
          >
            <Glyph d={GROUP_META[name].glyph} color={color} size={19} />
          </View>
          <View className="flex-1 pr-2">
            <Text className="font-sora-semibold text-[15px]" style={{ color: t.text }}>
              {name}
            </Text>
            <Text
              numberOfLines={1}
              className="mt-0.5 font-madefor text-[12px]"
              style={{ color: t.textMuted }}
            >
              {GROUP_META[name].span} · {stages.length} stages
            </Text>
          </View>
          <View className="mr-2 items-end">
            <Text
              className="font-sora-semibold text-[17px]"
              style={{ color: t.text, fontVariant: ['tabular-nums'] }}
            >
              {total.toLocaleString('en-IN')}
            </Text>
            <Text className="font-madefor text-[11px]" style={{ color: t.textMuted }}>
              {Math.round(share * 100)}%
            </Text>
          </View>
          <Animated.View style={chevronStyle}>
            <Glyph d={glyphs.chevronDown} color={t.textMuted} size={18} />
          </Animated.View>
        </View>
      </Pressable>

      {open ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(220).delay(60)}
          exiting={reduced ? undefined : FadeOut.duration(120)}
          className="mx-2 mb-2 rounded-xl px-3 py-1.5"
          style={{ backgroundColor: t.surface }}
        >
          {stages.map((st, i) => (
            <Pressable
              key={st.tag}
              disabled={!st.count}
              onPress={() => onStage(st.tag)}
              accessibilityRole="button"
              accessibilityLabel={`${STAGE_LABEL[st.tag] ?? st.tag}: ${st.count} leads`}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <View
                className="flex-row items-center py-2.5"
                style={i ? { borderTopWidth: 1, borderTopColor: t.border } : undefined}
              >
                <Text
                  numberOfLines={1}
                  className="font-madefor-medium text-[13px]"
                  style={{ color: st.count ? t.text : t.textMuted, width: 100 }}
                >
                  {STAGE_LABEL[st.tag] ?? st.tag}
                </Text>
                <View
                  className="mx-2 h-2 flex-1 overflow-hidden rounded-full"
                  style={{ backgroundColor: tint }}
                >
                  {st.count ? (
                    <View
                      className="h-full rounded-full"
                      style={{
                        width: `${(st.count / max) * 100}%`,
                        minWidth: 8,
                        backgroundColor: color,
                      }}
                    />
                  ) : null}
                </View>
                <Text
                  className="text-right font-madefor-semibold text-[13px]"
                  style={{
                    color: st.count ? t.text : t.textMuted,
                    minWidth: 30,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {st.count}
                </Text>
                <View className="ml-1.5" style={{ opacity: st.count ? 1 : 0 }}>
                  <Glyph d={glyphs.chevronRight} color={t.textMuted} size={13} />
                </View>
              </View>
            </Pressable>
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

// ─── Franchise performance table ────────────────────────────────────────────

function PerformanceTable({ t, vendorId }: { t: StaffTheme; vendorId: number }) {
  const { data, isPending } = useFranchisePerformance(vendorId);
  const [expanded, setExpanded] = useState(false);
  const rows = (data ?? []).slice().sort((a, b) => b.revenue - a.revenue);
  const shown = expanded ? rows : rows.slice(0, 6);
  const cell = 'font-madefor text-[13px]';

  return (
    <Card t={t}>
      <CardHeader t={t} title="Franchise Performance" right={<Pill t={t} label="By revenue" />} />
      {isPending ? (
        <Loading t={t} />
      ) : !rows.length ? (
        <Empty t={t} text="No franchise data yet." />
      ) : (
        <>
          <View className="flex-row pb-2">
            <Text className={`flex-[2] ${cell}`} style={{ color: t.textMuted }}>
              Franchise
            </Text>
            <Text className={`flex-1 text-right ${cell}`} style={{ color: t.textMuted }}>
              Leads
            </Text>
            <Text className={`flex-1 text-right ${cell}`} style={{ color: t.textMuted }}>
              Closed
            </Text>
            <Text className={`flex-[1.4] text-right ${cell}`} style={{ color: t.textMuted }}>
              Revenue
            </Text>
          </View>
          {shown.map((r) => {
            const conv = r.leads ? (r.closures / r.leads) * 100 : 0;
            return (
              <View
                key={r.franchise_id}
                className="flex-row items-center py-2.5"
                style={{ borderTopWidth: 1, borderTopColor: t.border }}
              >
                <View className="flex-[2] pr-2">
                  <Text
                    numberOfLines={1}
                    className="font-madefor-semibold text-[13px]"
                    style={{ color: t.text }}
                  >
                    {r.name}
                  </Text>
                  <Text className="font-madefor text-[11px]" style={{ color: t.textMuted }}>
                    {conv.toFixed(0)}% conversion
                  </Text>
                </View>
                <Text
                  className={`flex-1 text-right ${cell}`}
                  style={{ color: t.text, fontVariant: ['tabular-nums'] }}
                >
                  {r.leads}
                </Text>
                <Text
                  className={`flex-1 text-right ${cell}`}
                  style={{ color: t.text, fontVariant: ['tabular-nums'] }}
                >
                  {r.closures}
                </Text>
                <Text
                  className="flex-[1.4] text-right font-madefor-semibold text-[13px]"
                  style={{ color: t.text, fontVariant: ['tabular-nums'] }}
                >
                  {formatRupees(r.revenue)}
                </Text>
              </View>
            );
          })}
          {rows.length > 6 ? (
            <ShowMore
              t={t}
              expanded={expanded}
              count={rows.length}
              onPress={() => setExpanded((v) => !v)}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

function ShowMore({
  t,
  expanded,
  count,
  onPress,
}: {
  t: StaffTheme;
  expanded: boolean;
  count: number;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <View className="mt-2 items-center rounded-full py-2.5" style={{ backgroundColor: t.muted }}>
        <Text className="font-madefor-semibold text-[13px]" style={{ color: t.text }}>
          {expanded ? 'Show less' : `Show all ${count}`}
        </Text>
      </View>
    </Pressable>
  );
}

// ─── Average days per phase ─────────────────────────────────────────────────

// Same phases (and colours) as the Pipeline card.
const AVG_SEGMENTS = [
  { key: 'lead', group: 'Leads', label: 'Leads → Booking' },
  { key: 'project', group: 'Project', label: 'Final Measurement → Approval' },
  { key: 'production', group: 'Production', label: 'Tech Check → Ready to Dispatch' },
  { key: 'installation', group: 'Execution', label: 'Site Readiness → Handover' },
] as const;

const CLOCK_GLYPH = 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2';

function AvgDaysCard({
  t,
  vendorId,
  franchiseId,
}: {
  t: StaffTheme;
  vendorId: number;
  franchiseId?: number;
}) {
  const { data, isPending } = useAvgDaysPerStage(vendorId, franchiseId);
  const days = AVG_SEGMENTS.map((seg) => ({ ...seg, value: Math.round(data?.[seg.key] ?? 0) }));
  const total = days.reduce((sum, d) => sum + d.value, 0);
  const slowest = days.reduce((a, b) => (b.value > a.value ? b : a), days[0]);

  return (
    <Card t={t}>
      <View className="mb-3 flex-row items-center">
        <View
          className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: t.muted }}
        >
          <Glyph d={CLOCK_GLYPH} color={t.text} size={19} />
        </View>
        <View className="flex-1 pr-2">
          <Text
            className="font-sora-semibold text-[16px] tracking-[-0.3px]"
            style={{ color: t.text }}
          >
            Average Days per Phase
          </Text>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: t.textMuted }}>
            From first lead to handover
          </Text>
        </View>
        {total ? <Pill t={t} label={`≈ ${total} days`} /> : null}
      </View>

      {isPending ? (
        <Loading t={t} height={120} />
      ) : !total ? (
        <Empty t={t} text="Not enough completed stages yet." />
      ) : (
        <>
          {/* Where the time goes: 2px surface gap between segments */}
          <View className="h-3 flex-row overflow-hidden rounded-full" style={{ gap: 2 }}>
            {days.map((d) =>
              d.value > 0 ? (
                <View
                  key={d.key}
                  style={{ flex: d.value, backgroundColor: groupColor(t, d.group) }}
                />
              ) : null,
            )}
          </View>

          {/* Timeline of phases */}
          <View className="mt-4">
            {days.map((d, i) => {
              const color = groupColor(t, d.group);
              const tint = withAlpha(color, t.isDark ? 0.2 : 0.1);
              const share = d.value / total;
              const isSlowest = d.key === slowest.key && d.value > 0;
              const last = i === days.length - 1;
              return (
                <View key={d.key} className="flex-row">
                  {/* Rail: node + connector */}
                  <View className="mr-3 items-center" style={{ width: 40 }}>
                    <View
                      className="h-10 w-10 items-center justify-center rounded-xl"
                      style={{ backgroundColor: tint }}
                    >
                      <Glyph d={GROUP_META[d.group].glyph} color={color} size={18} />
                    </View>
                    {!last ? (
                      <View
                        className="my-1 w-[2px] flex-1 rounded-full"
                        style={{ backgroundColor: t.border }}
                      />
                    ) : null}
                  </View>
                  <View className={`flex-1 ${last ? '' : 'pb-4'}`}>
                    <View className="flex-row items-start justify-between">
                      <View className="flex-1 pr-2">
                        <Text
                          className="font-madefor-semibold text-[14px]"
                          style={{ color: t.text }}
                        >
                          {d.group}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="mt-0.5 font-madefor text-[12px]"
                          style={{ color: t.textMuted }}
                        >
                          {d.label}
                        </Text>
                      </View>
                      <Text
                        className="font-sora-semibold text-[18px]"
                        style={{ color: t.text, fontVariant: ['tabular-nums'] }}
                      >
                        {d.value}
                        <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
                          {' '}
                          {d.value === 1 ? 'day' : 'days'}
                        </Text>
                      </Text>
                    </View>
                    <View className="mt-2 flex-row items-center">
                      <View
                        className="h-1.5 flex-1 overflow-hidden rounded-full"
                        style={{ backgroundColor: tint }}
                      >
                        {d.value ? (
                          <View
                            className="h-full rounded-full"
                            style={{
                              width: `${share * 100}%`,
                              minWidth: 6,
                              backgroundColor: color,
                            }}
                          />
                        ) : null}
                      </View>
                      <Text
                        className="ml-2 font-madefor text-[11px]"
                        style={{ color: t.textMuted, minWidth: 30, textAlign: 'right' }}
                      >
                        {Math.round(share * 100)}%
                      </Text>
                    </View>
                    {isSlowest ? (
                      <View className="mt-2 flex-row">
                        <View
                          className="rounded-md px-1.5 py-0.5"
                          style={{ backgroundColor: tint }}
                        >
                          <Text
                            className="font-madefor-semibold text-[11px]"
                            style={{ color: t.text }}
                          >
                            Slowest phase
                          </Text>
                        </View>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}
    </Card>
  );
}

// ─── Leads by franchise ─────────────────────────────────────────────────────

// One series, one hue (aqua, slot 3 of the chart palette).
const FRANCHISE_HUE = { light: '#00b894', dark: '#00a888' };
const STORE_GLYPH =
  'M3 9h18l-1.5-5h-15L3 9ZM4 9v11h16V9M9 20v-6h6v6M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0';

function LeadsByFranchiseCard({
  t,
  vendorId,
  onFranchise,
}: {
  t: StaffTheme;
  vendorId: number;
  onFranchise: (id: number, name: string) => void;
}) {
  const reduced = useReducedMotion();
  const { data, isPending } = useLeadsByFranchise(vendorId);
  const [expanded, setExpanded] = useState(false);
  const rows = (data ?? []).slice().sort((a, b) => b.leads - a.leads);
  const shown = expanded ? rows : rows.slice(0, 5);
  const max = Math.max(1, ...rows.map((r) => r.leads));
  const total = rows.reduce((sum, r) => sum + r.leads, 0);
  const hue = t.isDark ? FRANCHISE_HUE.dark : FRANCHISE_HUE.light;
  const tint = withAlpha(hue, t.isDark ? 0.2 : 0.1);

  return (
    <Card t={t}>
      <View className="mb-3 flex-row items-center">
        <View
          className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: tint }}
        >
          <Glyph d={STORE_GLYPH} color={hue} size={19} />
        </View>
        <View className="flex-1 pr-2">
          <Text
            className="font-sora-semibold text-[16px] tracking-[-0.3px]"
            style={{ color: t.text }}
          >
            Leads by Franchise
          </Text>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: t.textMuted }}>
            Tap a franchise to see its leads
          </Text>
        </View>
        {total ? <Pill t={t} label={`${total.toLocaleString('en-IN')} leads`} /> : null}
      </View>

      {isPending ? (
        <Loading t={t} />
      ) : !rows.length ? (
        <Empty t={t} text="No franchise leads yet." />
      ) : (
        <>
          {shown.map((r, i) => {
            const top = i === 0;
            const share = total ? r.leads / total : 0;
            return (
              <Animated.View
                key={r.franchise_id}
                layout={reduced ? undefined : LinearTransition.duration(220)}
                entering={reduced ? undefined : FadeIn.duration(200)}
                exiting={reduced ? undefined : FadeOut.duration(120)}
              >
                <Pressable
                  onPress={() => onFranchise(r.franchise_id, r.name)}
                  accessibilityRole="button"
                  accessibilityLabel={`${i + 1}. ${r.name}: ${r.leads} leads, ${Math.round(share * 100)} percent. View leads`}
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                >
                  <View
                    className="mb-2 flex-row items-center rounded-2xl px-3 py-3"
                    style={{ backgroundColor: top ? tint : t.muted }}
                  >
                    <View
                      className="mr-3 h-9 w-9 items-center justify-center rounded-xl"
                      style={{ backgroundColor: top ? hue : t.surface }}
                    >
                      <Text
                        className="font-sora-semibold text-[13px]"
                        style={{ color: top ? '#FFFFFF' : t.text }}
                      >
                        {i + 1}
                      </Text>
                    </View>
                    <View className="flex-1 pr-3">
                      <View className="flex-row items-center justify-between">
                        <Text
                          numberOfLines={1}
                          className="flex-1 pr-2 font-madefor-semibold text-[14px]"
                          style={{ color: t.text }}
                        >
                          {r.name}
                        </Text>
                        <Text
                          className="font-sora-semibold text-[15px]"
                          style={{ color: t.text, fontVariant: ['tabular-nums'] }}
                        >
                          {r.leads.toLocaleString('en-IN')}
                        </Text>
                      </View>
                      <View className="mt-1.5 flex-row items-center">
                        <View
                          className="h-1.5 flex-1 overflow-hidden rounded-full"
                          style={{ backgroundColor: top ? withAlpha(hue, 0.18) : t.border }}
                        >
                          <View
                            className="h-full rounded-full"
                            style={{
                              width: `${(r.leads / max) * 100}%`,
                              minWidth: r.leads ? 6 : 0,
                              backgroundColor: hue,
                            }}
                          />
                        </View>
                        <Text
                          className="ml-2 font-madefor text-[11px]"
                          style={{ color: t.textMuted, minWidth: 30, textAlign: 'right' }}
                        >
                          {Math.round(share * 100)}%
                        </Text>
                      </View>
                    </View>
                    <Glyph d={glyphs.chevronRight} color={t.textMuted} size={14} />
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
          {rows.length > 5 ? (
            <ShowMore
              t={t}
              expanded={expanded}
              count={rows.length}
              onPress={() => setExpanded((v) => !v)}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

// ─── Sheets ─────────────────────────────────────────────────────────────────

function DashboardSheet({
  t,
  sheet,
  vendorId,
  franchiseId,
  onClose,
}: {
  t: StaffTheme;
  sheet: Sheet | null;
  vendorId: number;
  franchiseId?: number;
  onClose: () => void;
}) {
  const ref = useRef<BottomSheetModal>(null);

  useEffect(() => {
    if (sheet) ref.current?.present();
  }, [sheet]);

  if (!sheet) return null;
  const common = { t, sheetRef: ref, onDismiss: onClose };

  if (sheet.kind === 'overdue') {
    return <OverdueSheet key={sheet.which} {...common} vendorId={vendorId} which={sheet.which} />;
  }
  if (sheet.kind === 'franchise') {
    return (
      <LeadsSheet
        key={`f${sheet.id}`}
        {...common}
        title={sheet.name}
        subtitle="Leads in this franchise"
        query={{ kind: 'franchise', vendorId, franchiseId: sheet.id }}
      />
    );
  }
  return (
    <LeadsSheet
      key={`s${sheet.tag}`}
      {...common}
      title={STAGE_LABEL[sheet.tag] ?? sheet.tag}
      subtitle="Leads in this stage"
      query={{ kind: 'stage', vendorId, tag: sheet.tag, franchiseId }}
    />
  );
}

interface SheetProps {
  t: StaffTheme;
  sheetRef: RefObject<BottomSheetModal | null>;
  onDismiss: () => void;
}

/** Search bar (more than 10 rows) and sort chips, pinned above a sheet's list. */
function ListToolbar<T>({
  t,
  ctl,
  sortOptions,
  placeholder,
  count,
}: {
  t: StaffTheme;
  ctl: ReturnType<typeof useSearchSort<T>>;
  sortOptions: SortOption<T>[];
  placeholder: string;
  count: number;
}) {
  if (count < 2) return null;
  return (
    <View>
      {ctl.searchable ? (
        <SheetSearchBar t={t} value={ctl.query} onChange={ctl.setQuery} placeholder={placeholder} />
      ) : null}
      <SortChips t={t} options={sortOptions} value={ctl.sortKey} onChange={ctl.setSortKey} />
    </View>
  );
}

const codeNum = (code: string | null) => Number((code ?? '').replace(/\D/g, '')) || 0;

const LEAD_SORTS: SortOption<DashboardLead>[] = [
  { key: 'new', label: 'Newest', compare: (a, b) => codeNum(b.lead_code) - codeNum(a.lead_code) },
  { key: 'old', label: 'Oldest', compare: (a, b) => codeNum(a.lead_code) - codeNum(b.lead_code) },
  { key: 'az', label: 'Name A–Z', compare: (a, b) => a.name.localeCompare(b.name) },
];

const leadText = (l: DashboardLead) =>
  [l.lead_code, l.name, l.franchise_name, l.stage_tag ? STAGE_LABEL[l.stage_tag] : '']
    .filter(Boolean)
    .join(' ');

function LeadsSheet({
  t,
  sheetRef,
  onDismiss,
  title,
  subtitle,
  query,
}: SheetProps & {
  title: string;
  subtitle: string;
  query:
    | { kind: 'franchise'; vendorId: number; franchiseId: number }
    | { kind: 'stage'; vendorId: number; tag: string; franchiseId?: number };
}) {
  const franchiseQ = useFranchiseLeads(
    query.vendorId,
    query.kind === 'franchise' ? query.franchiseId : undefined,
  );
  const stageQ = useStageLeads(
    query.vendorId,
    query.kind === 'stage' ? query.tag : undefined,
    query.kind === 'stage' ? query.franchiseId : undefined,
  );
  const q = query.kind === 'franchise' ? franchiseQ : stageQ;
  const rows = useMemo(() => q.data ?? [], [q.data]);
  const ctl = useSearchSort(rows, leadText, LEAD_SORTS);

  return (
    <StaffSheet
      sheetRef={sheetRef}
      t={t}
      title={title}
      subtitle={q.data ? `${rows.length} ${subtitle.toLowerCase()}` : subtitle}
      snapPoints={['60%', '92%']}
      onDismiss={onDismiss}
      toolbar={
        <ListToolbar
          t={t}
          ctl={ctl}
          sortOptions={LEAD_SORTS}
          placeholder="Search code, name or franchise"
          count={rows.length}
        />
      }
    >
      <ListState
        t={t}
        pending={q.isPending}
        error={q.isError}
        empty={!rows.length}
        emptyText="No leads."
      >
        {ctl.shown.length ? (
          ctl.shown.map((l) => (
            <AnimatedRow key={`${l.id}-${l.instance_id ?? 0}`}>
              <LeadRow
                t={t}
                code={l.lead_code}
                name={l.name}
                {...leadRowStyle(t, l, query.kind === 'stage' ? query.tag : undefined)}
              />
            </AnimatedRow>
          ))
        ) : (
          <NoMatches t={t} query={ctl.query} />
        )}
      </ListState>
    </StaffSheet>
  );
}

const OVERDUE_SORTS: SortOption<OverdueItem>[] = [
  { key: 'most', label: 'Most late', compare: (a, b) => b.days_overdue - a.days_overdue },
  { key: 'least', label: 'Least late', compare: (a, b) => a.days_overdue - b.days_overdue },
  { key: 'az', label: 'Name A–Z', compare: (a, b) => a.name.localeCompare(b.name) },
];

const overdueText = (r: OverdueItem) =>
  [r.lead_code, r.name, r.franchise_name, r.instance_title].filter(Boolean).join(' ');

function OverdueSheet({
  t,
  sheetRef,
  onDismiss,
  vendorId,
  which,
}: SheetProps & { vendorId: number; which: 'installations' | 'production' }) {
  const q = useOverdueList(which, vendorId);
  const rows = useMemo(() => q.data ?? [], [q.data]);
  const ctl = useSearchSort(rows, overdueText, OVERDUE_SORTS);
  const color = which === 'installations' ? staffAccents.rose : staffAccents.amber;

  return (
    <StaffSheet
      sheetRef={sheetRef}
      t={t}
      title={which === 'installations' ? 'Overdue installations' : 'Overdue production'}
      subtitle={q.data ? `${rows.length} overdue` : undefined}
      snapPoints={['60%', '92%']}
      onDismiss={onDismiss}
      toolbar={
        <ListToolbar
          t={t}
          ctl={ctl}
          sortOptions={OVERDUE_SORTS}
          placeholder="Search code, name or franchise"
          count={rows.length}
        />
      }
    >
      <ListState
        t={t}
        pending={q.isPending}
        error={q.isError}
        empty={!rows.length}
        emptyText="Nothing overdue. 🎉"
      >
        {ctl.shown.length ? (
          ctl.shown.map((r) => {
            const due = formatDate(
              which === 'installations' ? r.expected_end : r.expected_ready_date,
            );
            const instance = r.instance_title
              ? `${r.instance_title}${r.quantity_index ? ` #${r.quantity_index}` : ''}`
              : null;
            return (
              <AnimatedRow key={`${r.id}-${r.instance_title ?? ''}-${r.quantity_index ?? 0}`}>
                <LeadRow
                  t={t}
                  code={r.lead_code}
                  name={r.name}
                  accent={lateColor(t, r.days_overdue)}
                  chips={[
                    ...(r.franchise_name ? [{ label: r.franchise_name }] : []),
                    ...(instance ? [{ label: instance, color }] : []),
                  ]}
                  meta={due ? `Due ${due}` : undefined}
                  badge={`${r.days_overdue}d late`}
                  badgeColor={lateColor(t, r.days_overdue)}
                />
              </AnimatedRow>
            );
          })
        ) : (
          <NoMatches t={t} query={ctl.query} />
        )}
      </ListState>
    </StaffSheet>
  );
}

const leadInitials = (name: string) =>
  name
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '•';

interface RowChip {
  label: string;
  /** Hue for the chip's tint and dot; omit for a neutral chip. */
  color?: string;
}

function LeadRow({
  t,
  code,
  name,
  accent,
  chips = [],
  meta,
  badge,
  badgeColor,
}: {
  t: StaffTheme;
  code: string | null;
  name: string;
  /** Hue for the initials tile and code tag. */
  accent: string;
  chips?: RowChip[];
  meta?: string;
  badge?: string;
  badgeColor?: string;
}) {
  const tint = withAlpha(accent, t.isDark ? 0.22 : 0.12);
  return (
    <View
      className="mb-2 flex-row rounded-[20px] p-3"
      style={{ backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}
    >
      <View
        className="mr-3 h-11 w-11 items-center justify-center rounded-2xl"
        style={{ backgroundColor: tint }}
      >
        <Text className="font-sora-semibold text-[14px]" style={{ color: accent }}>
          {leadInitials(name)}
        </Text>
      </View>
      <View className="flex-1">
        <View className="flex-row items-start">
          <View className="flex-1 pr-2">
            <View className="flex-row">
              <View className="rounded-md px-1.5 py-0.5" style={{ backgroundColor: t.muted }}>
                <Text className="font-madefor-semibold text-[11px]" style={{ color: t.textMuted }}>
                  {code ?? '—'}
                </Text>
              </View>
            </View>
            <Text
              numberOfLines={1}
              className="mt-1 font-madefor-semibold text-[15px]"
              style={{ color: t.text }}
            >
              {name}
            </Text>
          </View>
          {badge ? (
            <View
              className="rounded-full px-2.5 py-1"
              style={{ backgroundColor: withAlpha(badgeColor ?? accent, t.isDark ? 0.25 : 0.12) }}
            >
              <Text
                className="font-madefor-semibold text-[12px]"
                style={{ color: t.isDark ? t.text : (badgeColor ?? accent) }}
              >
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        {chips.length ? (
          <View className="mt-2 flex-row flex-wrap" style={{ gap: 6 }}>
            {chips.map((c) => (
              <View
                key={c.label}
                className="flex-row items-center rounded-full px-2 py-0.5"
                style={{
                  backgroundColor: c.color ? withAlpha(c.color, t.isDark ? 0.2 : 0.1) : t.muted,
                }}
              >
                {c.color ? (
                  <View
                    className="mr-1 h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                ) : null}
                <Text
                  numberOfLines={1}
                  className="font-madefor-medium text-[11px]"
                  style={{ color: t.text }}
                >
                  {c.label}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {meta ? (
          <Text
            numberOfLines={1}
            className="mt-1.5 font-madefor text-[12px]"
            style={{ color: t.textMuted }}
          >
            {meta}
          </Text>
        ) : null}
      </View>
      <View className="ml-2 self-center">
        <Glyph d={glyphs.chevronRight} color={t.textMuted} size={16} />
      </View>
    </View>
  );
}

/** Phase colour for a lead (Pipeline hues), plus its stage + franchise chips. */
function leadRowStyle(t: StaffTheme, l: DashboardLead, sheetTag?: string) {
  const tag = l.stage_tag ?? sheetTag;
  const accent = tag ? groupColor(t, stageGroup(tag)) : t.text;
  const chips: RowChip[] = [];
  // In a stage sheet every row is that stage, so the chip would only repeat the title.
  if (l.stage_tag && !sheetTag)
    chips.push({ label: STAGE_LABEL[l.stage_tag] ?? l.stage_tag, color: accent });
  if (l.franchise_name) chips.push({ label: l.franchise_name });
  return { accent, chips };
}

/** Severity colour for overdue items: amber → orange → red. */
function lateColor(t: StaffTheme, days: number) {
  if (days > 60) return t.isDark ? '#F87171' : '#DC2626';
  if (days > 30) return t.isDark ? '#FB923C' : '#EA580C';
  return t.isDark ? '#FBBF24' : '#D97706';
}

function ListState({
  t,
  pending,
  error,
  empty,
  emptyText,
  children,
}: {
  t: StaffTheme;
  pending: boolean;
  error: boolean;
  empty: boolean;
  emptyText: string;
  children: ReactNode;
}) {
  if (pending) return <Loading t={t} height={200} />;
  if (error) return <Empty t={t} text="Couldn’t load this list. Close and try again." />;
  if (empty) return <Empty t={t} text={emptyText} />;
  return <>{children}</>;
}

function formatDate(d?: string) {
  if (!d) return null;
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ─── Franchise picker sheet ─────────────────────────────────────────────────

type FranchiseOption = { id: number | undefined; name: string; hint: string };

const FRANCHISE_SORTS: SortOption<FranchiseOption>[] = [
  { key: 'az', label: 'A–Z', compare: (a, b) => a.name.localeCompare(b.name) },
  { key: 'za', label: 'Z–A', compare: (a, b) => b.name.localeCompare(a.name) },
];

export function FranchiseSheet({
  sheetRef,
  t,
  franchises,
  loading,
  value,
  onChange,
}: {
  sheetRef: RefObject<BottomSheetModal | null>;
  t: StaffTheme;
  franchises: { id: number; franchise_name: string; franchise_code?: string }[];
  loading: boolean;
  value?: number;
  onChange: (id: number | undefined) => void;
}) {
  const options = useMemo<FranchiseOption[]>(
    () =>
      franchises.map((f) => ({ id: f.id, name: f.franchise_name, hint: f.franchise_code ?? '' })),
    [franchises],
  );
  const ctl = useSearchSort(options, (o) => `${o.name} ${o.hint}`, FRANCHISE_SORTS);
  const overall: FranchiseOption = {
    id: undefined,
    name: 'Overall',
    hint: 'All franchises combined',
  };
  // "Overall" stays pinned first unless a search is hiding it.
  const list = ctl.query.trim() ? ctl.shown : [overall, ...ctl.shown];

  return (
    <StaffSheet
      sheetRef={sheetRef}
      t={t}
      title="Select franchise"
      subtitle="Revenue, pipeline and average days update for your choice."
      onDismiss={() => ctl.setQuery('')}
      toolbar={
        <ListToolbar
          t={t}
          ctl={ctl}
          sortOptions={FRANCHISE_SORTS}
          placeholder="Search franchise"
          count={options.length}
        />
      }
    >
      {loading ? (
        <Loading t={t} height={120} />
      ) : list.length ? (
        list.map((o) => (
          <AnimatedRow key={o.id ?? 'overall'}>
            <FranchiseOptionRow
              t={t}
              option={o}
              active={o.id === value}
              onPress={() => onChange(o.id)}
            />
          </AnimatedRow>
        ))
      ) : (
        <NoMatches t={t} query={ctl.query} />
      )}
    </StaffSheet>
  );
}

function FranchiseOptionRow({
  t,
  option,
  active,
  onPress,
}: {
  t: StaffTheme;
  option: FranchiseOption;
  active: boolean;
  onPress: () => void;
}) {
  const hintColor = active
    ? withAlpha(t.brandText.length === 7 ? t.brandText : '#FFFFFF', 0.7)
    : t.textMuted;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <View
        className="mb-2 flex-row items-center rounded-2xl px-4 py-3.5"
        style={{ backgroundColor: active ? t.brand : t.muted }}
      >
        <View className="flex-1 pr-2">
          <Text
            numberOfLines={1}
            className="font-madefor-semibold text-[15px]"
            style={{ color: active ? t.brandText : t.text }}
          >
            {option.name}
          </Text>
          {option.hint ? (
            <Text
              numberOfLines={1}
              className="mt-0.5 font-madefor text-[12px]"
              style={{ color: hintColor }}
            >
              {option.hint}
            </Text>
          ) : null}
        </View>
        <View
          className="h-5 w-5 items-center justify-center rounded-full border-2"
          style={{ borderColor: active ? t.brandText : t.border }}
        >
          {active ? (
            <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.brandText }} />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
