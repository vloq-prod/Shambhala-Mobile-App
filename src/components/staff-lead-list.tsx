import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabScrollProps } from '@/components/floating-tab-bar';
import { isDashboardUser } from '@/components/staff-dashboard';
import { G, Glyph, HUE, type Hue } from '@/components/staff-modules';
import { StaffSheet } from '@/components/staff-sheet';
import { STAGE_LABEL, stageGroup } from '@/lib/staff-dashboard-api';
import { type LeadSource, type ModuleLead, useModuleLeads } from '@/lib/staff-leads-api';
import { type StaffTheme, useStaffTheme, withAlpha } from '@/lib/staff-theme';
import type { User } from '@/store/auth-slice';

// A Modules menu item's leads: the web CRM's stage tables as a mobile list.

const ICON = {
  back: 'm15 18-6-6 6-6',
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  store:
    'm2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4M2 7h20M22 7v3a2 2 0 0 1-2 2 2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7',
  phone:
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z',
  pin: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0ZM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM22 6l-10 7L2 6',
  sofa: 'M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0ZM4 18v2M20 18v2',
  calendar:
    'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  layers: 'm12 2 10 5-10 5L2 7l10-5ZM2 17l10 5 10-5M2 12l10 5 10-5',
  note: 'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2ZM14 2v6h6M16 13H8M16 17H8M10 9H8',
} as const;

const PHASE_HUE: Record<ReturnType<typeof stageGroup>, Hue> = {
  Leads: 'blue',
  Project: 'violet',
  Production: 'amber',
  Execution: 'green',
};

const PRIORITY_HUE: Record<string, Hue> = { high: 'orange', medium: 'amber', low: 'green' };

const hueOf = (t: StaffTheme, h: Hue) => (t.isDark ? HUE[h].dark : HUE[h].light);

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?';

function formatDate(d: string | null) {
  if (!d) return null;
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export interface LeadListParams {
  title: string;
  group?: string;
  hue: Hue;
  glyph: string;
  source: LeadSource;
  franchiseId?: number;
  franchiseName?: string;
}

export function StaffLeadListScreen({ user, params }: { user: User; params: LeadListParams }) {
  const t = useStaffTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const sheetRef = useRef<BottomSheetModal>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<ModuleLead | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  useEffect(() => {
    if (open) sheetRef.current?.present();
  }, [open]);

  const overall =
    isDashboardUser(user) ||
    /^admin$/i.test(String((user.user_type as { user_type?: string })?.user_type ?? ''));
  const scope = useMemo(
    () => ({
      vendorId: user.vendor_id,
      userId: user.id,
      userType: String((user.user_type as { user_type?: string })?.user_type ?? '')
        .toLowerCase()
        .replace(/[_\s]+/g, '-'),
      franchiseId: params.franchiseId ?? (overall ? undefined : (user.franchise_id ?? undefined)),
      overall,
    }),
    [user, params.franchiseId, overall],
  );

  const q = useModuleLeads(params.source, scope, search);
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const total = q.data?.pages[0]?.count;
  const color = hueOf(t, params.hue);
  // Lists that span stages show each lead's stage.
  const showStage = params.source.kind === 'stage' && params.source.tag === 'ALL';

  const refresh = () => {
    setRefreshing(true);
    void q.refetch().finally(() => setRefreshing(false));
  };

  return (
    <View className="flex-1" style={{ backgroundColor: t.background }}>
      {/* Header (fixed) */}
      <View style={{ paddingTop: insets.top + 8 }} className="px-4 pb-3">
        <View className="mb-4 flex-row items-center">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            className="active:opacity-60"
          >
            <View
              className="h-11 w-11 items-center justify-center rounded-full"
              style={{ backgroundColor: t.surface }}
            >
              <Glyph d={ICON.back} color={t.text} size={20} />
            </View>
          </Pressable>
          <View className="flex-1 px-3">
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              className="font-sora-semibold text-[22px] tracking-[-0.6px]"
              style={{ color: t.text }}
            >
              {params.title}
            </Text>
            <Text
              numberOfLines={1}
              className="font-madefor text-[12px]"
              style={{ color: t.textMuted }}
            >
              {[params.group, params.franchiseName || 'Overall'].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        {/* Summary banner */}
        <Animated.View
          entering={reduced ? undefined : FadeInDown.duration(320)}
          className="mb-3 flex-row items-center rounded-[20px] px-4 py-3.5"
          style={{ backgroundColor: withAlpha(color, t.isDark ? 0.2 : 0.1) }}
        >
          <View
            className="mr-3 h-11 w-11 items-center justify-center rounded-[14px]"
            style={{ backgroundColor: t.surface }}
          >
            <Glyph d={params.glyph} color={color} size={20} />
          </View>
          <View className="flex-1">
            <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
              {search ? `Matching “${search}”` : 'Total in this list'}
            </Text>
            <Text
              className="font-sora-bold text-[24px] tracking-[-0.6px]"
              style={{ color: t.text, fontVariant: ['tabular-nums'] }}
            >
              {total === undefined ? '–' : total.toLocaleString('en-IN')}
              <Text className="font-madefor text-[13px]" style={{ color: t.textMuted }}>
                {'  '}
                {total === 1 ? 'lead' : 'leads'}
              </Text>
            </Text>
          </View>
          {q.isFetching && !q.isFetchingNextPage && !refreshing ? (
            <ActivityIndicator color={color} />
          ) : null}
        </Animated.View>

        {/* Search */}
        <View
          className="flex-row items-center rounded-2xl px-3.5"
          style={{ backgroundColor: t.surface, height: 46 }}
        >
          <Glyph d={G.search} color={t.textMuted} size={18} />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search name, code or phone…"
            placeholderTextColor={t.textMuted}
            autoCorrect={false}
            returnKeyType="search"
            className="ml-2.5 flex-1 font-madefor text-[15px]"
            style={{ color: t.text }}
            accessibilityLabel="Search leads"
          />
          {searchInput ? (
            <Pressable
              onPress={() => setSearchInput('')}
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
      </View>

      <FlatList
        {...tabScrollProps}
        data={items}
        keyExtractor={(l) => l.key}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, flexGrow: 1 }}
        ItemSeparatorComponent={() => <View className="h-2" />}
        renderItem={({ item, index }) => (
          <Animated.View
            entering={
              reduced || index > 12 ? undefined : FadeInDown.duration(300).delay(index * 30)
            }
          >
            <LeadRow t={t} lead={item} showStage={showStage} onPress={() => setOpen(item)} />
          </Animated.View>
        )}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.textMuted} />
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
        }}
        ListFooterComponent={
          q.isFetchingNextPage ? (
            <View className="py-5">
              <ActivityIndicator color={t.textMuted} />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          q.isLoading ? (
            <Skeleton t={t} />
          ) : (
            <EmptyState
              t={t}
              color={color}
              glyph={params.glyph}
              error={q.isError}
              search={search}
              onRetry={() => void q.refetch()}
            />
          )
        }
      />

      <LeadSheet sheetRef={sheetRef} t={t} lead={open} onDismiss={() => setOpen(null)} />
    </View>
  );
}

// ─── Row ────────────────────────────────────────────────────────────────────

// Each lead gets its own hue (stable per lead), so the list isn't one colour.
const ROW_HUES: Hue[] = ['blue', 'violet', 'amber', 'green', 'aqua', 'orange'];
const leadHue = (lead: ModuleLead): Hue => ROW_HUES[Math.abs(lead.id) % ROW_HUES.length];

/** Quiet priority for list rows: a coloured dot and plain text after the code. */
function PriorityInline({ t, priority }: { t: StaffTheme; priority: string | null }) {
  const h = priority ? PRIORITY_HUE[priority.toLowerCase()] : undefined;
  if (!priority || !h) return null;
  return (
    <View className="ml-2.5 flex-row items-center">
      <View className="mr-1 h-1.5 w-1.5 rounded-full" style={{ backgroundColor: hueOf(t, h) }} />
      <Text className="font-madefor-medium text-[12px]" style={{ color: t.textMuted }}>
        {priority}
      </Text>
    </View>
  );
}

function FurnitureChips({
  t,
  items,
  color,
  max,
}: {
  t: StaffTheme;
  items: string[];
  color: string;
  max?: number;
}) {
  const shown = max ? items.slice(0, max) : items;
  const extra = items.length - shown.length;
  return (
    <View className="flex-row flex-wrap">
      {shown.map((x) => (
        <View
          key={x}
          className="mr-1.5 mt-1.5 flex-row items-center rounded-lg px-2 py-1"
          style={{ backgroundColor: withAlpha(color, t.isDark ? 0.18 : 0.08) }}
        >
          <Glyph d={ICON.sofa} color={color} size={12} />
          <Text
            numberOfLines={1}
            className="ml-1 max-w-[180px] font-madefor-medium text-[11.5px]"
            style={{ color: t.text }}
          >
            {x}
          </Text>
        </View>
      ))}
      {extra > 0 ? (
        <View className="mt-1.5 rounded-lg px-2 py-1" style={{ backgroundColor: t.muted }}>
          <Text className="font-madefor-semibold text-[11.5px]" style={{ color: t.textMuted }}>
            +{extra}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function LeadRow({
  t,
  lead,
  showStage,
  onPress,
}: {
  t: StaffTheme;
  lead: ModuleLead;
  showStage: boolean;
  onPress: () => void;
}) {
  const accent = hueOf(t, leadHue(lead));
  const stageHue = lead.stageTag ? PHASE_HUE[stageGroup(lead.stageTag)] : null;
  const detail = lead.note ?? (lead.furnitureTypes.length ? lead.furnitureTypes.join(' · ') : null);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${lead.name}${lead.code ? `, ${lead.code}` : ''}${lead.priority ? `, ${lead.priority} priority` : ''}. Preview`}
      className="active:opacity-75"
    >
      <View
        className="flex-row overflow-hidden rounded-[18px]"
        style={{ backgroundColor: t.surface, borderWidth: t.isDark ? 1 : 0, borderColor: t.border }}
      >
        <View className="flex-1 py-3 pl-4 pr-2">
          <View className="flex-row items-center">
            <Text
              numberOfLines={1}
              className="shrink font-madefor-semibold text-[12px] tracking-[0.4px]"
              style={{ color: accent }}
            >
              {lead.code ?? 'No lead code'}
            </Text>
            <PriorityInline t={t} priority={lead.priority} />
          </View>
          <Text
            numberOfLines={1}
            className="mt-1 font-sora-semibold text-[16px] tracking-[-0.2px]"
            style={{ color: t.text }}
          >
            {lead.name}
          </Text>
          <View className="mt-1 flex-row items-center">
            {showStage && lead.stageTag && stageHue ? (
              <>
                <View
                  className="mr-1 h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: hueOf(t, stageHue) }}
                />
                <Text className="font-madefor-medium text-[12.5px]" style={{ color: t.text }}>
                  {STAGE_LABEL[lead.stageTag] ?? lead.stageTag}
                </Text>
                {detail ? (
                  <Text className="mx-1.5 text-[12.5px]" style={{ color: t.textMuted }}>
                    ·
                  </Text>
                ) : null}
              </>
            ) : detail && !lead.note ? (
              <View className="mr-1">
                <Glyph d={ICON.sofa} color={t.textMuted} size={12} />
              </View>
            ) : null}
            <Text
              numberOfLines={1}
              className="flex-1 font-madefor text-[12.5px]"
              style={{ color: t.textMuted }}
            >
              {detail ?? (showStage ? '' : 'No furniture type yet')}
            </Text>
          </View>
        </View>

        <View className="justify-center pr-3">
          <Glyph d={G.chevronRight} color={t.textMuted} size={16} />
        </View>
      </View>
    </Pressable>
  );
}

// ─── States ─────────────────────────────────────────────────────────────────

function Skeleton({ t }: { t: StaffTheme }) {
  return (
    <View accessibilityLabel="Loading leads">
      {Array.from({ length: 6 }, (_, i) => (
        <View
          key={i}
          className="mb-2 flex-row items-center rounded-[20px] p-3.5"
          style={{ backgroundColor: t.surface, opacity: 1 - i * 0.12 }}
        >
          <View className="mr-3 h-12 w-12 rounded-[15px]" style={{ backgroundColor: t.muted }} />
          <View className="flex-1">
            <View className="h-3 w-16 rounded" style={{ backgroundColor: t.muted }} />
            <View className="mt-2 h-4 w-40 rounded" style={{ backgroundColor: t.muted }} />
            <View className="mt-2 h-3 w-24 rounded" style={{ backgroundColor: t.muted }} />
          </View>
        </View>
      ))}
    </View>
  );
}

function EmptyState({
  t,
  color,
  glyph,
  error,
  search,
  onRetry,
}: {
  t: StaffTheme;
  color: string;
  glyph: string;
  error: boolean;
  search: string;
  onRetry: () => void;
}) {
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      className="flex-1 items-center justify-center px-8 py-16"
    >
      <View
        className="h-16 w-16 items-center justify-center rounded-[20px]"
        style={{ backgroundColor: withAlpha(color, t.isDark ? 0.2 : 0.1) }}
      >
        <Glyph d={error ? G.alert : glyph} color={color} size={26} />
      </View>
      <Text className="mt-4 text-center font-sora-semibold text-[16px]" style={{ color: t.text }}>
        {error ? 'Couldn’t load leads' : search ? 'No matching leads' : 'No leads here yet'}
      </Text>
      <Text className="mt-1 text-center font-madefor text-[13px]" style={{ color: t.textMuted }}>
        {error
          ? 'Check your connection and try again.'
          : search
            ? 'Try a different name, lead code or phone number.'
            : 'Leads appear here as they reach this stage.'}
      </Text>
      {error ? (
        <Pressable onPress={onRetry} accessibilityRole="button" className="mt-4 active:opacity-70">
          <View className="rounded-full px-4 py-2.5" style={{ backgroundColor: t.brand }}>
            <Text className="font-madefor-semibold text-[13px]" style={{ color: t.brandText }}>
              Try again
            </Text>
          </View>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

// ─── Preview sheet ──────────────────────────────────────────────────────────

const cleanRemark = (s: string) =>
  s
    .replace(/\*\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

function InfoSection({
  t,
  title,
  glyph,
  color,
  children,
}: {
  t: StaffTheme;
  title: string;
  glyph: string;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <View className="mt-3 rounded-[18px] px-3.5 pb-1 pt-3" style={{ backgroundColor: t.muted }}>
      <View className="mb-1 flex-row items-center">
        <View
          className="mr-2 h-6 w-6 items-center justify-center rounded-[8px]"
          style={{ backgroundColor: withAlpha(color, t.isDark ? 0.24 : 0.14) }}
        >
          <Glyph d={glyph} color={color} size={13} />
        </View>
        <Text
          className="font-madefor-semibold text-[11.5px] uppercase tracking-[0.9px]"
          style={{ color: t.textMuted }}
        >
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

function Field({
  t,
  label,
  value,
  first,
  stacked,
  children,
}: {
  t: StaffTheme;
  label: string;
  value?: string | null;
  first?: boolean;
  /** Long values (address, chips) go under the label instead of beside it. */
  stacked?: boolean;
  children?: React.ReactNode;
}) {
  const empty = !children && !value;
  const border = first ? undefined : { borderTopWidth: 1, borderTopColor: t.border };
  const text = (
    <Text
      selectable
      className={`font-madefor-medium text-[14px] leading-[20px] ${stacked ? 'mt-0.5' : 'flex-1 text-right'}`}
      style={{ color: empty ? t.textMuted : t.text }}
    >
      {empty ? '—' : value}
    </Text>
  );
  if (stacked || children) {
    return (
      <View className="py-2.5" style={border}>
        <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
          {label}
        </Text>
        {children ?? text}
      </View>
    );
  }
  return (
    <View className="flex-row items-start py-2.5" style={border}>
      <Text
        className="mr-3 w-[38%] font-madefor text-[13px] leading-[20px]"
        style={{ color: t.textMuted }}
      >
        {label}
      </Text>
      {text}
    </View>
  );
}

function ActionButton({
  t,
  label,
  glyph,
  hue,
  onPress,
}: {
  t: StaffTheme;
  label: string;
  glyph: string;
  hue: Hue;
  onPress?: () => void;
}) {
  const c = hueOf(t, hue);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      className="flex-1 active:opacity-70"
    >
      <View
        className="mx-1 items-center rounded-2xl py-2.5"
        style={{ backgroundColor: withAlpha(c, t.isDark ? 0.2 : 0.1), opacity: onPress ? 1 : 0.4 }}
      >
        <View
          className="h-8 w-8 items-center justify-center rounded-full"
          style={{ backgroundColor: c }}
        >
          <Glyph d={glyph} color="#FFFFFF" size={15} />
        </View>
        <Text className="mt-1 font-madefor-semibold text-[12px]" style={{ color: t.text }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

function Person({ t, name, hue }: { t: StaffTheme; name: string | null; hue: Hue }) {
  if (!name)
    return (
      <Text className="mt-0.5 font-madefor-medium text-[14px]" style={{ color: t.textMuted }}>
        Not assigned
      </Text>
    );
  const c = hueOf(t, hue);
  return (
    <View className="mt-1 flex-row items-center">
      <View
        className="mr-2 h-7 w-7 items-center justify-center rounded-full"
        style={{ backgroundColor: withAlpha(c, t.isDark ? 0.24 : 0.14) }}
      >
        <Text className="font-sora-semibold text-[11px]" style={{ color: c }}>
          {initials(name)}
        </Text>
      </View>
      <Text className="flex-1 font-madefor-medium text-[14px]" style={{ color: t.text }}>
        {name}
      </Text>
    </View>
  );
}

function LeadSheet({
  sheetRef,
  t,
  lead,
  onDismiss,
}: {
  sheetRef: React.RefObject<BottomSheetModal | null>;
  t: StaffTheme;
  lead: ModuleLead | null;
  onDismiss: () => void;
}) {
  const accent = lead ? hueOf(t, leadHue(lead)) : t.text;
  const open = (url: string) => void Linking.openURL(url).catch(() => undefined);
  const openDetails = () => {
    if (!lead) return;
    sheetRef.current?.dismiss();
    router.push({
      pathname: '/staff-lead/[id]',
      params: { id: String(lead.id), name: lead.name, code: lead.code ?? '' },
    });
  };
  const tel = (p: string) => `tel:${p.replace(/\s/g, '')}`;
  const mapUrl = lead?.siteMapLink
    ? /^https?:\/\//i.test(lead.siteMapLink)
      ? lead.siteMapLink
      : `https://${lead.siteMapLink}`
    : null;

  return (
    <StaffSheet
      sheetRef={sheetRef}
      t={t}
      title="Lead preview"
      snapPoints={['78%', '94%']}
      onDismiss={onDismiss}
    >
      {lead ? (
        <View className="pb-4">
          {/* Hero: avatar, name, code on one compact row; opens full details */}
          <Pressable
            onPress={openDetails}
            accessibilityRole="button"
            accessibilityLabel={`${lead.name}. View full details`}
            className="active:opacity-75"
          >
            <View
              className="flex-row items-center rounded-[20px] px-3.5 py-3"
              style={{ backgroundColor: withAlpha(accent, t.isDark ? 0.18 : 0.08) }}
            >
              <View
                className="mr-3 h-12 w-12 items-center justify-center rounded-full"
                style={{ backgroundColor: accent }}
              >
                <Text className="font-sora-semibold text-[16px]" style={{ color: '#FFFFFF' }}>
                  {initials(lead.name)}
                </Text>
              </View>
              <View className="flex-1">
                <Text
                  selectable
                  numberOfLines={1}
                  className="font-sora-semibold text-[17px] tracking-[-0.3px]"
                  style={{ color: t.text }}
                >
                  {lead.name}
                </Text>
                <View className="mt-0.5">
                  <Text
                    selectable
                    className="font-madefor-semibold text-[12.5px] tracking-[0.4px]"
                    style={{ color: accent }}
                  >
                    {lead.code ?? 'No lead code'}
                  </Text>
                </View>
              </View>
              <View className="ml-2">
                <Glyph d={G.chevronRight} color={t.textMuted} size={18} />
              </View>
            </View>
          </Pressable>

          {/* Quick actions */}
          <View className="-mx-1 mt-3 flex-row">
            <ActionButton
              t={t}
              label="Call"
              glyph={ICON.phone}
              hue="green"
              onPress={lead.phone ? () => open(tel(lead.phone!)) : undefined}
            />
            <ActionButton
              t={t}
              label="Email"
              glyph={ICON.mail}
              hue="blue"
              onPress={lead.email ? () => open(`mailto:${lead.email}`) : undefined}
            />
            <ActionButton
              t={t}
              label="Map"
              glyph={ICON.pin}
              hue="orange"
              onPress={mapUrl ? () => open(mapUrl) : undefined}
            />
          </View>

          <InfoSection t={t} title="Contact" glyph={ICON.phone} color={hueOf(t, 'green')}>
            <Field t={t} first label="Contact" value={lead.phone} />
            <Field t={t} label="Alt Contact" value={lead.altPhone} />
            <Field t={t} label="Email" value={lead.email} />
          </InfoSection>

          <InfoSection t={t} title="Site" glyph={ICON.pin} color={hueOf(t, 'orange')}>
            <Field t={t} first label="City" value={lead.city} />
            <Field t={t} stacked label="Site Address" value={lead.address} />
            <Field t={t} label="Site Type" value={lead.siteType} />
            <Field t={t} label="Site Map Link">
              {mapUrl ? (
                <Pressable
                  onPress={() => open(mapUrl)}
                  accessibilityRole="link"
                  className="mt-0.5 flex-row items-center active:opacity-60"
                >
                  <Text
                    numberOfLines={1}
                    className="flex-1 font-madefor-semibold text-[14px]"
                    style={{ color: hueOf(t, 'blue') }}
                  >
                    Open in Maps
                  </Text>
                  <Glyph d={G.chevronRight} color={hueOf(t, 'blue')} size={14} />
                </Pressable>
              ) : undefined}
            </Field>
          </InfoSection>

          <InfoSection t={t} title="Requirement" glyph={ICON.sofa} color={hueOf(t, 'violet')}>
            <Field t={t} first label="Furniture Type">
              {lead.furnitureTypes.length ? (
                <FurnitureChips t={t} items={lead.furnitureTypes} color={hueOf(t, 'violet')} />
              ) : undefined}
            </Field>
            <Field t={t} label="Furniture Structures">
              {lead.furnitureStructures.length ? (
                <FurnitureChips t={t} items={lead.furnitureStructures} color={hueOf(t, 'aqua')} />
              ) : undefined}
            </Field>
            <Field t={t} label="Source" value={lead.source} />
            <Field t={t} label="Architect Name" value={lead.architect} />
          </InfoSection>

          <InfoSection t={t} title="Team" glyph={ICON.user} color={hueOf(t, 'blue')}>
            <Field t={t} first label="Sales Executive">
              <Person t={t} name={lead.salesExecutive} hue="blue" />
            </Field>
            <Field t={t} label="Site Supervisor">
              <Person t={t} name={lead.siteSupervisor} hue="amber" />
            </Field>
          </InfoSection>

          <InfoSection t={t} title="Designer Remark" glyph={ICON.note} color={hueOf(t, 'amber')}>
            <Text
              selectable
              className="pb-2.5 pt-1 font-madefor text-[13.5px] leading-[20px]"
              style={{ color: lead.designerRemark ? t.text : t.textMuted }}
            >
              {lead.designerRemark ? cleanRemark(lead.designerRemark) : 'No remark added.'}
            </Text>
          </InfoSection>

          {lead.note ? (
            <InfoSection t={t} title="Miscellaneous" glyph={G.alert} color={hueOf(t, 'orange')}>
              <Text className="pb-2.5 pt-1 font-madefor text-[13.5px]" style={{ color: t.text }}>
                {lead.note}
              </Text>
            </InfoSection>
          ) : null}

          <Pressable
            onPress={openDetails}
            accessibilityRole="button"
            className="mt-4 active:opacity-75"
          >
            <View
              className="flex-row items-center justify-center rounded-2xl py-3.5"
              style={{ backgroundColor: t.brand }}
            >
              <Text className="font-madefor-semibold text-[15px]" style={{ color: t.brandText }}>
                View full details
              </Text>
              <View className="ml-1.5">
                <Glyph d={G.chevronRight} color={t.brandText} size={16} />
              </View>
            </View>
          </Pressable>

          <View className="mt-3 flex-row items-center justify-center">
            <Glyph d={ICON.calendar} color={t.textMuted} size={13} />
            <Text className="ml-1.5 font-madefor text-[12px]" style={{ color: t.textMuted }}>
              Created {formatDate(lead.createdAt) ?? '—'}
            </Text>
          </View>
        </View>
      ) : null}
    </StaffSheet>
  );
}
