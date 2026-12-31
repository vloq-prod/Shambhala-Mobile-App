import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glyph, type Hue } from '@/components/staff-modules';
import { type StaffLead, useLeadMergedStage, useStaffLead } from '@/lib/staff-lead-details-api';
import { type StaffTheme, useStaffTheme, withAlpha } from '@/lib/staff-theme';
import type { User } from '@/store/auth-slice';

import { DetailsTab } from './details-tab';
import { ChatTab, DocumentsTab, HistoryTab, PaymentsTab, TodoTab } from './other-tabs';
import { Empty, hueOf, ICON, Loading, type OpenFile, useFileViewer } from './ui';

// Full lead details for staff: name + code header with a ⋯ actions menu,
// then swipeable tabs like the web CRM's lead page (Lead Details, History,
// Payment, Documents, To-Do Task, Chats).

type TabKey = 'details' | 'history' | 'payments' | 'documents' | 'todo' | 'chat';

const TABS: { key: TabKey; label: string; glyph: string }[] = [
  { key: 'details', label: 'Details', glyph: ICON.info },
  { key: 'history', label: 'History', glyph: ICON.history },
  { key: 'payments', label: 'Payments', glyph: ICON.rupee },
  { key: 'documents', label: 'Documents', glyph: ICON.folder },
  { key: 'todo', label: 'To-Do', glyph: ICON.todo },
  { key: 'chat', label: 'Chat', glyph: ICON.chat },
];

const ROW_HUES: Hue[] = ['blue', 'violet', 'amber', 'green', 'aqua', 'orange'];

const DOTS =
  'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z';
const COPY =
  'M8 4h10a2 2 0 0 1 2 2v12M16 8H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2Z';

const tap = () => void Haptics.selectionAsync().catch(() => undefined);

export function StaffLeadDetailsScreen({
  user,
  leadId,
  fallbackName,
  fallbackCode,
}: {
  user: User;
  leadId: number;
  fallbackName?: string;
  fallbackCode?: string;
}) {
  const t = useStaffTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const qc = useQueryClient();
  const vendorId = user.vendor_id;
  const lead = useStaffLead(vendorId, user.id, leadId);
  const merged = useLeadMergedStage(vendorId, leadId);
  const { open, viewer } = useFileViewer();

  const [tab, setTab] = useState<TabKey>('details');
  const [visited, setVisited] = useState<Set<TabKey>>(() => new Set(['details']));
  const [refreshing, setRefreshing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pager = useRef<FlatList<TabKey>>(null);

  const select = useCallback((key: TabKey, scroll: boolean) => {
    setTab(key);
    setVisited((v) => (v.has(key) ? v : new Set(v).add(key)));
    if (scroll)
      pager.current?.scrollToIndex({ index: TABS.findIndex((x) => x.key === key), animated: true });
  }, []);

  const refresh = () => {
    setRefreshing(true);
    void qc
      .invalidateQueries({
        predicate: (q) =>
          typeof q.queryKey[0] === 'string' &&
          q.queryKey[0].startsWith('staff-lead') &&
          q.queryKey.includes(leadId),
      })
      .finally(() => setRefreshing(false));
  };

  const data = lead.data;
  const name = data
    ? [data.firstname, data.lastname].filter(Boolean).join(' ').trim() || 'Unnamed'
    : (fallbackName ?? 'Lead');
  const code = data?.lead_code ?? fallbackCode ?? null;
  const accent = hueOf(t, ROW_HUES[Math.abs(leadId) % ROW_HUES.length]);

  return (
    <View className="flex-1" style={{ backgroundColor: t.background }}>
      {/* Header: back · name / code · ⋯ */}
      <View style={{ paddingTop: insets.top + 8 }} className="flex-row items-center px-4 pb-2">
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
            selectable
            numberOfLines={1}
            className="font-sora-semibold text-[19px] tracking-[-0.4px]"
            style={{ color: t.text }}
          >
            {name}
          </Text>
          <View className="mt-0.5 flex-row items-center">
            <Text
              selectable
              numberOfLines={1}
              className="shrink font-madefor-semibold text-[12.5px] tracking-[0.4px]"
              style={{ color: accent }}
            >
              {code ?? 'No lead code'}
            </Text>
            {data?.is_blocked ? (
              <View className="ml-2 flex-row items-center">
                <Glyph d={ICON.lock} color={hueOf(t, 'orange')} size={11} />
                <Text
                  className="ml-0.5 font-madefor-semibold text-[12px]"
                  style={{ color: hueOf(t, 'orange') }}
                >
                  Blocked
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <Pressable
          onPress={() => {
            tap();
            setMenuOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Lead actions"
          hitSlop={8}
          className="active:opacity-60"
        >
          <View
            className="h-11 w-11 items-center justify-center rounded-full"
            style={{ backgroundColor: menuOpen ? t.muted : t.surface }}
          >
            <Glyph d={DOTS} color={t.text} size={22} />
          </View>
        </Pressable>
      </View>

      <TabBar t={t} active={tab} onSelect={(k) => select(k, true)} />

      {lead.isLoading ? (
        <Loading t={t} />
      ) : lead.isError || !data ? (
        <Empty
          t={t}
          title="Couldn’t load this lead"
          body="Check your connection and try again."
          onRetry={() => void lead.refetch()}
        />
      ) : (
        <FlatList
          ref={pager}
          style={{ flex: 1 }}
          data={TABS.map((x) => x.key)}
          keyExtractor={(k) => k}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialNumToRender={1}
          windowSize={3}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onMomentumScrollEnd={(e) => {
            const key = TABS[Math.round(e.nativeEvent.contentOffset.x / width)]?.key;
            if (key && key !== tab) select(key, false);
          }}
          renderItem={({ item }) => (
            <View style={{ width }} className="flex-1">
              {visited.has(item) ? (
                item === 'chat' ? (
                  <ChatTab
                    t={t}
                    vendorId={vendorId}
                    leadId={leadId}
                    userId={user.id}
                    active={tab === 'chat'}
                    onOpen={open}
                  />
                ) : (
                  <ScrollView
                    contentContainerStyle={{
                      paddingHorizontal: 16,
                      paddingTop: 14,
                      paddingBottom: insets.bottom + 32,
                    }}
                    refreshControl={
                      <RefreshControl
                        refreshing={refreshing}
                        onRefresh={refresh}
                        tintColor={t.textMuted}
                      />
                    }
                  >
                    <Page
                      t={t}
                      tab={item}
                      lead={data}
                      vendorId={vendorId}
                      userId={user.id}
                      merged={merged.data === true}
                      onOpen={open}
                    />
                  </ScrollView>
                )
              ) : null}
            </View>
          )}
        />
      )}

      <ActionsMenu
        t={t}
        visible={menuOpen}
        top={insets.top + 60}
        lead={data}
        code={code}
        onClose={() => setMenuOpen(false)}
      />
      {viewer}
    </View>
  );
}

function Page({
  t,
  tab,
  lead,
  vendorId,
  userId,
  merged,
  onOpen,
}: {
  t: StaffTheme;
  tab: Exclude<TabKey, 'chat'>;
  lead: StaffLead;
  vendorId: number;
  userId: number;
  merged: boolean;
  onOpen: OpenFile;
}) {
  switch (tab) {
    case 'details':
      return (
        <DetailsTab
          t={t}
          lead={lead}
          vendorId={vendorId}
          userId={userId}
          merged={merged}
          onOpen={onOpen}
        />
      );
    case 'history':
      return <HistoryTab t={t} vendorId={vendorId} leadId={lead.id} onOpen={onOpen} />;
    case 'payments':
      return <PaymentsTab t={t} vendorId={vendorId} leadId={lead.id} onOpen={onOpen} />;
    case 'documents':
      return <DocumentsTab t={t} vendorId={vendorId} leadId={lead.id} onOpen={onOpen} />;
    case 'todo':
      return <TodoTab t={t} vendorId={vendorId} leadId={lead.id} />;
  }
}

// ─── Tab bar: icon + label tabs with a sliding underline ───────────────────

function TabBar({
  t,
  active,
  onSelect,
}: {
  t: StaffTheme;
  active: TabKey;
  onSelect: (k: TabKey) => void;
}) {
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const layouts = useRef<Partial<Record<TabKey, { x: number; w: number }>>>({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const [measured, setMeasured] = useState(false);

  const move = useCallback(
    (key: TabKey, animate: boolean) => {
      const l = layouts.current[key];
      if (!l) return;
      const cfg = { duration: animate && !reduced ? 240 : 0 };
      x.set(withTiming(l.x + 10, cfg));
      w.set(withTiming(l.w - 20, cfg));
      // Keep the active tab in view.
      scroll.current?.scrollTo({ x: Math.max(0, l.x - width / 2 + l.w / 2), animated: animate });
    },
    [reduced, width, x, w],
  );

  useEffect(() => {
    if (measured) move(active, true);
  }, [active, measured, move]);

  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
    width: w.get(),
  }));

  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: t.border }}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 6 }}
      >
        {TABS.map((tab) => {
          const on = tab.key === active;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                tap();
                onSelect(tab.key);
              }}
              onLayout={(e) => {
                const { x: lx, width: lw } = e.nativeEvent.layout;
                layouts.current[tab.key] = { x: lx, w: lw };
                if (Object.keys(layouts.current).length === TABS.length && !measured) {
                  setMeasured(true);
                  move(active, false);
                }
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={tab.label}
              className="active:opacity-60"
            >
              <View className="flex-row items-center px-3 pb-3 pt-2">
                <View
                  className="mr-1.5 h-7 w-7 items-center justify-center rounded-[9px]"
                  style={{ backgroundColor: on ? t.brand : t.muted }}
                >
                  <Glyph d={tab.glyph} color={on ? t.brandText : t.textMuted} size={14} />
                </View>
                <Text
                  className={`${on ? 'font-madefor-semibold' : 'font-madefor-medium'} text-[14px]`}
                  style={{ color: on ? t.text : t.textMuted }}
                >
                  {tab.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
        <Animated.View
          pointerEvents="none"
          className="absolute bottom-0 h-[3px] rounded-full"
          style={[{ backgroundColor: t.brand, opacity: measured ? 1 : 0 }, indicator]}
        />
      </ScrollView>
    </View>
  );
}

// ─── ⋯ actions menu (popover under the button) ──────────────────────────────

interface MenuItem {
  label: string;
  sub?: string | null;
  glyph: string;
  hue: Hue;
  run?: () => void;
}

function ActionsMenu({
  t,
  visible,
  top,
  lead,
  code,
  onClose,
}: {
  t: StaffTheme;
  visible: boolean;
  top: number;
  lead: StaffLead | undefined;
  code: string | null;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const phone = lead?.contact_no
    ? `${lead.country_code ?? ''}${lead.contact_no}`.replace(/[^\d+]/g, '')
    : null;
  const alt = lead?.alt_contact_no ? lead.alt_contact_no.replace(/[^\d+]/g, '') : null;
  const mapUrl = lead?.site_map_link
    ? /^https?:\/\//i.test(lead.site_map_link)
      ? lead.site_map_link
      : `https://${lead.site_map_link}`
    : null;
  const go = (url: string) => void Linking.openURL(url).catch(() => undefined);

  const items: MenuItem[] = [
    {
      label: 'Call',
      sub: phone,
      glyph: ICON.phone,
      hue: 'green',
      run: phone ? () => go(`tel:${phone}`) : undefined,
    },
    ...(alt
      ? [
          {
            label: 'Call alternate number',
            sub: alt,
            glyph: ICON.phone,
            hue: 'green' as Hue,
            run: () => go(`tel:${alt}`),
          },
        ]
      : []),
    {
      label: 'WhatsApp',
      sub: phone,
      glyph: ICON.chat,
      hue: 'aqua',
      run: phone ? () => go(`https://wa.me/${phone.replace('+', '')}`) : undefined,
    },
    {
      label: 'Email',
      sub: lead?.email || 'No email',
      glyph: ICON.mail,
      hue: 'blue',
      run: lead?.email ? () => go(`mailto:${lead.email}`) : undefined,
    },
    {
      label: 'Open in Maps',
      sub: mapUrl ? 'Site location' : 'No map link',
      glyph: ICON.pin,
      hue: 'orange',
      run: mapUrl ? () => go(mapUrl) : undefined,
    },
    {
      label: 'Copy lead code',
      sub: code,
      glyph: COPY,
      hue: 'violet',
      run: code ? () => void Clipboard.setStringAsync(code) : undefined,
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        className="flex-1"
        style={{ backgroundColor: 'rgba(0,0,0,0.16)' }}
        onPress={onClose}
        accessibilityLabel="Close menu"
      >
        <Animated.View
          entering={reduced ? undefined : ZoomIn.duration(170)}
          className="absolute right-4 w-[256px] overflow-hidden rounded-[20px] py-1"
          style={{
            top,
            transformOrigin: 'top right',
            backgroundColor: t.surface,
            borderWidth: t.isDark ? 1 : 0,
            borderColor: t.border,
            shadowColor: '#000',
            shadowOpacity: 0.16,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 10 },
            elevation: 12,
          }}
        >
          {items.map((it, i) => {
            const c = hueOf(t, it.hue);
            return (
              <Animated.View
                key={it.label}
                entering={reduced ? undefined : FadeIn.duration(160).delay(30 + i * 25)}
              >
                <Pressable
                  disabled={!it.run}
                  onPress={() => {
                    onClose();
                    it.run?.();
                  }}
                  accessibilityRole="menuitem"
                  accessibilityState={{ disabled: !it.run }}
                  className="active:opacity-60"
                >
                  <View
                    className="flex-row items-center px-3.5 py-2.5"
                    style={[
                      { opacity: it.run ? 1 : 0.4 },
                      i ? { borderTopWidth: 1, borderTopColor: t.border } : undefined,
                    ]}
                  >
                    <View
                      className="mr-3 h-8 w-8 items-center justify-center rounded-[10px]"
                      style={{ backgroundColor: withAlpha(c, t.isDark ? 0.24 : 0.12) }}
                    >
                      <Glyph d={it.glyph} color={c} size={15} />
                    </View>
                    <View className="flex-1">
                      <Text
                        className="font-madefor-semibold text-[14.5px]"
                        style={{ color: t.text }}
                      >
                        {it.label}
                      </Text>
                      {it.sub ? (
                        <Text
                          numberOfLines={1}
                          className="font-madefor text-[12px]"
                          style={{ color: t.textMuted }}
                        >
                          {it.sub}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
