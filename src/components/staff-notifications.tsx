import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { StaffSheet } from '@/components/staff-sheet';
import {
  type NotificationTab,
  type NotificationType,
  type StaffNotification,
  useMarkNotificationsRead,
  useStaffNotifications,
} from '@/lib/staff-notifications-api';
import { type StaffTheme, useStaffTheme, withAlpha } from '@/lib/staff-theme';
import type { User } from '@/store/auth-slice';

// System-user Notifications: the web CRM's Notifications page for mobile
// (same tabs, search and date groups), in the staff dashboard look.

const G = {
  back: 'm15 18-6-6 6-6',
  search: 'm21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  target:
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  briefcase:
    'M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z',
  message: 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z',
  check: 'M21 10.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.5M9 11l3 3L22 4',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7',
  zap: 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z',
  checkAll: 'M18 6 7 17l-5-5M22 10l-7.5 7.5L13 16',
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2',
} as const;

function Glyph({ d, color, size = 18 }: { d: string; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d={d} stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const TABS: { id: NotificationTab; label: string; glyph: string }[] = [
  { id: 'all', label: 'All', glyph: G.bell },
  { id: 'leads', label: 'Leads', glyph: G.target },
  { id: 'task', label: 'Tasks', glyph: G.briefcase },
  { id: 'mention', label: 'Mentions', glyph: G.message },
  { id: 'approval', label: 'Approvals', glyph: G.check },
];

// Same type → label/icon map as the web page; hues from the chart palette.
const TYPE_META: Record<
  NotificationType,
  { label: string; glyph: string; light: string; dark: string }
> = {
  LEAD_ASSIGNED: { label: 'Lead', glyph: G.target, light: '#008a17', dark: '#0aac23' },
  TASK_ASSIGNED: { label: 'Task', glyph: G.briefcase, light: '#257de0', dark: '#338ced' },
  CHAT_MENTION: { label: 'Mention', glyph: G.message, light: '#f2a600', dark: '#d28e05' },
  LEAD_MILESTONE: { label: 'Milestone', glyph: G.flag, light: '#6a4ce2', dark: '#9887ef' },
  LEAD_ACTION: { label: 'Lead action', glyph: G.zap, light: '#f47230', dark: '#e76624' },
  APPROVAL: { label: 'Approval', glyph: G.check, light: '#00b894', dark: '#00a888' },
};

function typeMeta(t: StaffTheme, type?: NotificationType | null) {
  const m = type ? TYPE_META[type] : undefined;
  if (!m) return { label: 'Update', glyph: G.bell, color: t.text, tint: t.muted };
  const color = t.isDark ? m.dark : m.light;
  return { label: m.label, glyph: m.glyph, color, tint: withAlpha(color, t.isDark ? 0.2 : 0.1) };
}

function relativeTime(iso: string) {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const GROUPS = ['Today', 'Yesterday', 'This Week', 'Earlier'] as const;

function groupByDate(items: StaffNotification[]) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const weekAgo = new Date(today.getTime() - 7 * 86_400_000);
  const map: Record<string, StaffNotification[]> = {};
  for (const n of items) {
    const d = new Date(n.created_at);
    const key =
      d.toDateString() === today.toDateString()
        ? 'Today'
        : d.toDateString() === yesterday.toDateString()
          ? 'Yesterday'
          : d > weekAgo
            ? 'This Week'
            : 'Earlier';
    (map[key] ??= []).push(n);
  }
  return GROUPS.filter((g) => map[g]).map((g) => ({ title: g, data: map[g] }));
}

export function StaffNotificationsScreen({ user }: { user: User }) {
  const t = useStaffTheme();
  const insets = useSafeAreaInsets();
  const padding = useTabScreenPadding();
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<NotificationTab>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<StaffNotification | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const sheetRef = useRef<BottomSheetModal>(null);

  // Debounced like the web page.
  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  const q = useStaffNotifications(user.vendor_id, user.id, tab, search);
  const markRead = useMarkNotificationsRead(user.id);
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const sections = useMemo(() => groupByDate(items), [items]);
  const unreadTotal = q.data?.pages[0]?.unreadCount ?? 0;
  const unreadLoaded = items.filter((n) => !n.is_read).map((n) => n.id);

  useEffect(() => {
    if (open) sheetRef.current?.present();
  }, [open]);

  const onPressItem = (n: StaffNotification) => {
    if (!n.is_read) markRead.mutate([n.id]);
    setOpen({ ...n, is_read: true });
  };

  const refresh = () => {
    setRefreshing(true);
    void q.refetch().finally(() => setRefreshing(false));
  };

  return (
    <View className="flex-1" style={{ backgroundColor: t.background }}>
      {/* Header (fixed) */}
      <View style={{ paddingTop: insets.top + 8 }} className="px-4 pb-2">
        <View className="mb-4 flex-row items-center">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <View
              className="h-11 w-11 items-center justify-center rounded-full"
              style={{ backgroundColor: t.surface }}
            >
              <Glyph d={G.back} color={t.text} size={20} />
            </View>
          </Pressable>
          <View className="flex-1 px-3">
            <Text
              accessibilityRole="header"
              className="font-sora-semibold text-[22px] tracking-[-0.6px]"
              style={{ color: t.text }}
            >
              Notifications
            </Text>
            <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
              {q.data
                ? unreadTotal
                  ? `${unreadTotal.toLocaleString('en-IN')} unread`
                  : 'You’re all caught up'
                : 'Your latest activities and updates'}
            </Text>
          </View>
          {unreadLoaded.length ? (
            <Animated.View
              entering={reduced ? undefined : FadeIn}
              exiting={reduced ? undefined : FadeOut}
            >
              <Pressable
                onPress={() => markRead.mutate(unreadLoaded)}
                accessibilityRole="button"
                accessibilityLabel="Mark all as read"
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <View
                  className="h-11 flex-row items-center rounded-full px-3.5"
                  style={{ backgroundColor: t.brand }}
                >
                  <Glyph d={G.checkAll} color={t.brandText} size={16} />
                  <Text
                    className="ml-1.5 font-madefor-semibold text-[13px]"
                    style={{ color: t.brandText }}
                  >
                    Read all
                  </Text>
                </View>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>

        {/* Search */}
        <View
          className="h-11 flex-row items-center rounded-2xl px-3.5"
          style={{ backgroundColor: t.surface }}
        >
          <Glyph d={G.search} color={t.textMuted} size={17} />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search notifications"
            placeholderTextColor={t.textMuted}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            accessibilityLabel="Search notifications"
            style={{
              flex: 1,
              marginLeft: 8,
              height: 44,
              color: t.text,
              fontFamily: 'Madefor-Regular',
              fontSize: 15,
            }}
          />
          {searchInput ? (
            <Pressable
              onPress={() => setSearchInput('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
            >
              <View
                className="h-5 w-5 items-center justify-center rounded-full"
                style={{ backgroundColor: t.textMuted }}
              >
                <Text className="font-madefor-semibold text-[10px]" style={{ color: t.surface }}>
                  ✕
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>

        {/* Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mt-3"
          contentContainerStyle={{ gap: 8, paddingRight: 8 }}
        >
          {TABS.map((tb) => {
            const active = tb.id === tab;
            return (
              <Pressable
                key={tb.id}
                onPress={() => setTab(tb.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <View
                  className="h-9 flex-row items-center rounded-full px-3.5"
                  style={{ backgroundColor: active ? t.brand : t.surface }}
                >
                  <Glyph d={tb.glyph} color={active ? t.brandText : t.text} size={15} />
                  <Text
                    className="ml-1.5 font-madefor-semibold text-[13px]"
                    style={{ color: active ? t.brandText : t.text }}
                  >
                    {tb.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* List */}
      {q.isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={t.textMuted} />
        </View>
      ) : q.isError ? (
        <EmptyState
          t={t}
          title="Couldn’t load notifications"
          text="Pull down or try again in a moment."
          onRetry={refresh}
        />
      ) : (
        <SectionList
          {...tabScrollProps}
          sections={sections}
          keyExtractor={(n) => String(n.id)}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 4,
            paddingBottom: padding.paddingBottom,
            flexGrow: 1,
          }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.textMuted} />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
          }}
          renderSectionHeader={({ section }) => (
            <View className="mb-2 mt-4 flex-row items-center">
              <Text
                className="font-madefor-semibold text-[11px] uppercase tracking-[0.8px]"
                style={{ color: t.textMuted }}
              >
                {section.title}
              </Text>
              <View className="ml-3 h-px flex-1" style={{ backgroundColor: t.border }} />
            </View>
          )}
          renderItem={({ item }) => (
            <NotificationRow t={t} n={item} onPress={() => onPressItem(item)} />
          )}
          ListEmptyComponent={
            <EmptyState
              t={t}
              title={search ? 'No matches' : 'No notifications'}
              text={search ? `Nothing found for “${search}”.` : 'New activity will show up here.'}
            />
          }
          ListFooterComponent={
            q.isFetchingNextPage ? (
              <View className="py-5">
                <ActivityIndicator color={t.textMuted} />
              </View>
            ) : items.length && !q.hasNextPage ? (
              <Text
                className="py-5 text-center font-madefor text-[12px]"
                style={{ color: t.textMuted }}
              >
                That’s everything
              </Text>
            ) : undefined
          }
        />
      )}

      <StaffSheet
        sheetRef={sheetRef}
        t={t}
        title={open?.title ?? ''}
        subtitle={
          open ? `${typeMeta(t, open.type).label} · ${relativeTime(open.created_at)}` : undefined
        }
        onDismiss={() => setOpen(null)}
      >
        {open ? <NotificationDetail t={t} n={open} /> : null}
      </StaffSheet>
    </View>
  );
}

function NotificationRow({
  t,
  n,
  onPress,
}: {
  t: StaffTheme;
  n: StaffNotification;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const m = typeMeta(t, n.type);
  const sender = n.sender?.user_name?.trim();
  return (
    <Animated.View
      layout={reduced ? undefined : LinearTransition.duration(200)}
      entering={reduced ? undefined : FadeIn.duration(180)}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${n.is_read ? '' : 'Unread. '}${n.title}. ${n.message}. ${relativeTime(n.created_at)}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        <View
          className="mb-2 flex-row rounded-[20px] p-3.5"
          style={{
            backgroundColor: t.surface,
            borderWidth: n.is_read ? (t.isDark ? 1 : 0) : 1,
            borderColor: n.is_read
              ? t.border
              : withAlpha(m.color.length === 7 ? m.color : '#000000', 0.35),
          }}
        >
          <View
            className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: m.tint }}
          >
            <Glyph d={m.glyph} color={m.color} size={18} />
          </View>
          <View className="flex-1">
            <View className="flex-row items-start">
              <Text
                numberOfLines={2}
                className={`flex-1 pr-2 text-[14px] ${n.is_read ? 'font-madefor-medium' : 'font-madefor-semibold'}`}
                style={{ color: t.text }}
              >
                {n.title}
              </Text>
              <Text className="font-madefor text-[11px]" style={{ color: t.textMuted }}>
                {relativeTime(n.created_at)}
              </Text>
            </View>
            <Text
              numberOfLines={2}
              className="mt-1 font-madefor text-[13px] leading-[18px]"
              style={{ color: t.textMuted }}
            >
              {n.message}
            </Text>
            <View className="mt-2 flex-row items-center">
              <View className="rounded-md px-1.5 py-0.5" style={{ backgroundColor: m.tint }}>
                <Text className="font-madefor-semibold text-[11px]" style={{ color: t.text }}>
                  {m.label}
                </Text>
              </View>
              {sender ? (
                <Text
                  numberOfLines={1}
                  className="ml-2 flex-1 font-madefor text-[12px]"
                  style={{ color: t.textMuted }}
                >
                  {sender}
                </Text>
              ) : (
                <View className="flex-1" />
              )}
              {!n.is_read ? (
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: '#EF4444' }} />
              ) : null}
            </View>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function NotificationDetail({ t, n }: { t: StaffTheme; n: StaffNotification }) {
  const m = typeMeta(t, n.type);
  const sender = n.sender?.user_name?.trim();
  const when = new Date(n.created_at).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  return (
    <View>
      <View className="rounded-2xl p-4" style={{ backgroundColor: m.tint }}>
        <View
          className="mb-2 h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: t.surface }}
        >
          <Glyph d={m.glyph} color={m.color} size={18} />
        </View>
        <Text className="font-madefor text-[15px] leading-[22px]" style={{ color: t.text }}>
          {n.message}
        </Text>
      </View>
      <View className="mt-3 rounded-2xl px-4 py-1" style={{ backgroundColor: t.muted }}>
        {sender ? <DetailRow t={t} glyph={G.user} label="From" value={sender} /> : null}
        <DetailRow t={t} glyph={G.clock} label="Received" value={when} border={!!sender} />
        <DetailRow t={t} glyph={m.glyph} label="Type" value={m.label} border />
      </View>
      <Text className="mt-3 px-1 font-madefor text-[12px]" style={{ color: t.textMuted }}>
        Open the CRM on the web to act on this.
      </Text>
    </View>
  );
}

function DetailRow({
  t,
  glyph,
  label,
  value,
  border,
}: {
  t: StaffTheme;
  glyph: string;
  label: string;
  value: string;
  border?: boolean;
}) {
  return (
    <View
      className="flex-row items-center py-3"
      style={border ? { borderTopWidth: 1, borderTopColor: t.border } : undefined}
    >
      <Glyph d={glyph} color={t.textMuted} size={16} />
      <Text className="ml-2.5 w-20 font-madefor text-[13px]" style={{ color: t.textMuted }}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        className="flex-1 text-right font-madefor-semibold text-[13px]"
        style={{ color: t.text }}
      >
        {value}
      </Text>
    </View>
  );
}

function EmptyState({
  t,
  title,
  text,
  onRetry,
}: {
  t: StaffTheme;
  title: string;
  text: string;
  onRetry?: () => void;
}) {
  return (
    <View className="flex-1 items-center justify-center px-8 py-16">
      <View
        className="mb-3 h-14 w-14 items-center justify-center rounded-2xl"
        style={{ backgroundColor: t.surface }}
      >
        <Glyph d={G.bell} color={t.textMuted} size={24} />
      </View>
      <Text className="font-sora-semibold text-[16px]" style={{ color: t.text }}>
        {title}
      </Text>
      <Text className="mt-1 text-center font-madefor text-[13px]" style={{ color: t.textMuted }}>
        {text}
      </Text>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button">
          <View className="mt-4 rounded-full px-4 py-2.5" style={{ backgroundColor: t.brand }}>
            <Text className="font-madefor-semibold text-[13px]" style={{ color: t.brandText }}>
              Try again
            </Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
