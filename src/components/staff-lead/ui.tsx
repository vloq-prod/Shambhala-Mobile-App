import { Image } from 'expo-image';
import { type ComponentRef, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import {
  UniversalDocumentViewer,
  type ViewerDocument,
} from '@/components/file-viewer/UniversalDocumentViewer';
import { UniversalImageViewer } from '@/components/file-viewer/UniversalImageViewer';
import { G, Glyph, HUE, type Hue } from '@/components/staff-modules';
import type { LeadFile } from '@/lib/staff-lead-details-api';
import { type StaffTheme, withAlpha } from '@/lib/staff-theme';

// Building blocks shared by the staff lead details tabs (same look as the
// lead list and its preview sheet).

export const ICON = {
  back: 'm15 18-6-6 6-6',
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  phone:
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z',
  pin: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0ZM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM22 6l-10 7L2 6',
  sofa: 'M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0ZM4 18v2M20 18v2',
  calendar:
    'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  note: 'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2ZM14 2v6h6M16 13H8M16 17H8M10 9H8',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  image:
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM21 15l-5-5L5 21',
  building:
    'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18ZM6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4',
  rupee: 'M6 3h12M6 8h12M6 13l8.5 8M6 13h3M9 13c6.67 0 6.67-10 0-10',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2',
  check: 'M20 6 9 17l-5-5',
  history: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7v5l4 2',
  folder:
    'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
  todo: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 16v-4M12 8h.01',
  send: 'm22 2-7 20-4-9-9-4ZM22 2 11 13',
  lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 11V7a5 5 0 0 1 10 0v4',
  ruler:
    'M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0ZM14.5 12.5l2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2',
  palette:
    'M12 22a10 10 0 1 1 10-10c0 2.5-2 3-3.5 3H16a2 2 0 0 0-1.5 3.3A2 2 0 0 1 13 22ZM7.5 10.5h.01M10.5 6.5h.01M15.5 7.5h.01',
  handshake:
    'm11 17 2 2a1 1 0 1 0 3-3M14 14l2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4M21 3l1 11h-2M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8',
} as const;

export const hueOf = (t: StaffTheme, h: Hue) => (t.isDark ? HUE[h].dark : HUE[h].light);

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?';

export function fmtDate(d: string | null | undefined) {
  if (!d) return null;
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtDateTime(d: string | null | undefined) {
  if (!d) return null;
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
}

export const rupees = (v: number | null | undefined) =>
  `₹${Math.round(Number(v ?? 0)).toLocaleString('en-IN')}`;

/** Drops the " - role" suffix the CRM adds to user names. */
export const cleanName = (name: string | null | undefined) =>
  name ? name.replace(/\s+-\s+[a-z-]+$/i, '').trim() : null;

export const cleanText = (s: string) =>
  s
    .replace(/\*\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

// ─── Layout ─────────────────────────────────────────────────────────────────

export function Card({
  t,
  title,
  glyph,
  hue,
  right,
  children,
}: {
  t: StaffTheme;
  title?: string;
  glyph?: string;
  hue?: Hue;
  right?: ReactNode;
  children: ReactNode;
}) {
  const c = hue ? hueOf(t, hue) : t.textMuted;
  return (
    <View
      className="mb-3 rounded-[20px] px-4 pb-1.5 pt-3.5"
      style={{ backgroundColor: t.surface, borderWidth: t.isDark ? 1 : 0, borderColor: t.border }}
    >
      {title ? (
        <View className="mb-1 flex-row items-center">
          {glyph ? (
            <View
              className="mr-2 h-7 w-7 items-center justify-center rounded-[9px]"
              style={{ backgroundColor: withAlpha(c, t.isDark ? 0.24 : 0.12) }}
            >
              <Glyph d={glyph} color={c} size={14} />
            </View>
          ) : null}
          <Text
            accessibilityRole="header"
            className="flex-1 font-sora-semibold text-[15px] tracking-[-0.2px]"
            style={{ color: t.text }}
          >
            {title}
          </Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Field({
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
  children?: ReactNode;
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
        className="mr-3 w-[40%] font-madefor text-[13px] leading-[20px]"
        style={{ color: t.textMuted }}
      >
        {label}
      </Text>
      {text}
    </View>
  );
}

export function Person({ t, name, hue }: { t: StaffTheme; name: string | null; hue: Hue }) {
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

export function Chips({ t, items, hue }: { t: StaffTheme; items: string[]; hue: Hue }) {
  const c = hueOf(t, hue);
  return (
    <View className="flex-row flex-wrap">
      {items.map((x) => (
        <View
          key={x}
          className="mr-1.5 mt-1.5 rounded-lg px-2 py-1"
          style={{ backgroundColor: withAlpha(c, t.isDark ? 0.18 : 0.08) }}
        >
          <Text className="font-madefor-medium text-[12px]" style={{ color: t.text }}>
            {x}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Big number tiles (money summaries). */
export function StatGrid({
  t,
  items,
}: {
  t: StaffTheme;
  items: { label: string; value: string; hue: Hue }[];
}) {
  return (
    <View className="-mx-1 mb-2 flex-row flex-wrap">
      {items.map((s, i) => {
        const c = hueOf(t, s.hue);
        // An odd last tile spans the row.
        const full = items.length % 2 === 1 && i === items.length - 1;
        return (
          <View key={s.label} className={`${full ? 'w-full' : 'w-1/2'} p-1`}>
            <View
              className="rounded-2xl px-3 py-3"
              style={{ backgroundColor: withAlpha(c, t.isDark ? 0.16 : 0.07) }}
            >
              <Text className="font-madefor text-[12px]" style={{ color: t.textMuted }}>
                {s.label}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="mt-1 font-sora-semibold text-[18px] tracking-[-0.4px]"
                style={{ color: t.text, fontVariant: ['tabular-nums'] }}
              >
                {s.value}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Inline pill switcher for a section's own sub-tabs (e.g. Designing). */
/**
 * Segmented control for a stage's inner sections: a soft track with a white
 * (surface) pill that slides to the selected tab. Up to three tabs share the
 * width; more scroll sideways and keep the selected one in view.
 */
export function SubTabs<K extends string>({
  t,
  tabs,
  value,
  onChange,
}: {
  t: StaffTheme;
  tabs: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (k: K) => void;
}) {
  const fit = tabs.length <= 3;
  const [layouts, setLayouts] = useState<Partial<Record<K, { x: number; w: number }>>>({});
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const active = layouts[value];

  useEffect(() => {
    if (!active) return;
    if (w.get() === 0) {
      // First placement: no slide in from the left edge.
      x.set(active.x);
      w.set(active.w);
    } else {
      x.set(withTiming(active.x, { duration: 220 }));
      w.set(withTiming(active.w, { duration: 220 }));
    }
    if (!fit) scroll.current?.scrollTo({ x: Math.max(0, active.x - 48), animated: true });
  }, [active, fit, x, w]);

  const pill = useAnimatedStyle(() => ({ left: x.get(), width: w.get() }));

  const row = (
    <View className="flex-row">
      <Animated.View
        pointerEvents="none"
        className="absolute bottom-0 top-0 rounded-[10px]"
        style={[
          pill,
          {
            backgroundColor: t.isDark ? withAlpha('#FFFFFF', 0.1) : t.surface,
            borderWidth: t.isDark ? 1 : 0,
            borderColor: t.border,
            shadowColor: '#000000',
            shadowOpacity: t.isDark ? 0 : 0.08,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
            elevation: t.isDark ? 0 : 2,
          },
        ]}
      />
      {tabs.map((tab) => {
        const on = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            onLayout={(e) => {
              const { x: lx, width } = e.nativeEvent.layout;
              setLayouts((l) =>
                l[tab.key]?.x === lx && l[tab.key]?.w === width
                  ? l
                  : { ...l, [tab.key]: { x: lx, w: width } },
              );
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${tab.label}${tab.count !== undefined ? `, ${tab.count}` : ''}`}
            className={fit ? 'flex-1 active:opacity-70' : 'active:opacity-70'}
          >
            <View className="flex-row items-center justify-center px-3 py-2">
              <Text
                numberOfLines={1}
                className="font-madefor-semibold text-[13px]"
                style={{ color: on ? t.text : t.textMuted, flexShrink: 1 }}
              >
                {tab.label}
              </Text>
              {tab.count !== undefined && tab.count > 0 ? (
                <View
                  className="ml-1.5 h-[18px] min-w-[18px] items-center justify-center rounded-full px-1"
                  style={{
                    backgroundColor: on ? t.brand : withAlpha(t.textMuted, t.isDark ? 0.24 : 0.16),
                  }}
                >
                  <Text
                    className="font-madefor-semibold text-[10.5px]"
                    style={{ color: on ? t.brandText : t.textMuted }}
                  >
                    {tab.count}
                  </Text>
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View
      className="mb-3 rounded-[13px] p-[3px]"
      style={{ backgroundColor: t.isDark ? withAlpha('#FFFFFF', 0.05) : withAlpha(t.text, 0.05) }}
    >
      {fit ? (
        row
      ) : (
        <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}>
          {row}
        </ScrollView>
      )}
    </View>
  );
}

// ─── Group switcher + accordion row (Details and Documents tabs) ─────────────

export function GroupSwitcher<K extends string>({
  t,
  groups,
  value,
  onChange,
}: {
  t: StaffTheme;
  groups: { key: K; title: string; hue: Hue }[];
  value: K;
  onChange: (k: K) => void;
}) {
  if (groups.length < 2) return null;
  return (
    <View
      className="mb-3 flex-row rounded-2xl p-1"
      style={{ backgroundColor: t.surface, borderWidth: t.isDark ? 1 : 0, borderColor: t.border }}
    >
      {groups.map((g) => {
        const active = g.key === value;
        const c = hueOf(t, g.hue);
        return (
          <Pressable
            key={g.key}
            onPress={() => !active && onChange(g.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={g.title}
            className="flex-1 active:opacity-70"
          >
            <View
              className="items-center rounded-xl py-2"
              style={{ backgroundColor: active ? withAlpha(c, t.isDark ? 0.26 : 0.12) : undefined }}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="font-madefor-semibold text-[12.5px]"
                style={{ color: active ? c : t.textMuted }}
              >
                {g.title}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A tappable accordion row: leading badge, title, coloured subtitle, turning chevron. */
export function AccordionHeader({
  t,
  title,
  subtitle,
  subtitleColor,
  leading,
  expanded,
  onPress,
}: {
  t: StaffTheme;
  title: string;
  subtitle?: string | null;
  subtitleColor?: string;
  leading: ReactNode;
  expanded: boolean;
  onPress: () => void;
}) {
  const turn = useSharedValue(expanded ? 1 : 0);
  useEffect(() => {
    turn.set(withTiming(expanded ? 1 : 0, { duration: 200 }));
  }, [expanded, turn]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 180}deg` }] }));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ''}`}
      className="active:opacity-80"
    >
      <View
        className="flex-row items-center rounded-2xl px-3.5 py-3.5"
        style={{
          backgroundColor: t.surface,
          borderWidth: 1,
          borderColor: expanded ? withAlpha(t.brand, 0.45) : t.border,
        }}
      >
        <View className="mr-3">{leading}</View>
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="font-sora-semibold text-[15px]"
            style={{ color: t.text }}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              className="mt-0.5 font-madefor-medium text-[12px]"
              style={{ color: subtitleColor ?? t.textMuted }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Animated.View style={chevron}>
          <Glyph d={G.chevronDown} color={t.textMuted} size={18} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** Round tinted badge used as an accordion row's leading element. */
export function RoundBadge({ t, hue, children }: { t: StaffTheme; hue: Hue; children: ReactNode }) {
  return (
    <View
      className="h-7 w-7 items-center justify-center rounded-full"
      style={{ backgroundColor: withAlpha(hueOf(t, hue), t.isDark ? 0.24 : 0.14) }}
    >
      {children}
    </View>
  );
}

// ─── States ─────────────────────────────────────────────────────────────────

export function Loading({ t }: { t: StaffTheme }) {
  return (
    <View className="items-center py-12" accessibilityLabel="Loading">
      <ActivityIndicator color={t.textMuted} />
    </View>
  );
}

export function Empty({
  t,
  glyph = ICON.info,
  title,
  body,
  onRetry,
}: {
  t: StaffTheme;
  glyph?: string;
  title: string;
  body?: string;
  onRetry?: () => void;
}) {
  return (
    <View className="items-center px-8 py-10">
      <View
        className="h-14 w-14 items-center justify-center rounded-[18px]"
        style={{ backgroundColor: t.muted }}
      >
        <Glyph d={glyph} color={t.textMuted} size={24} />
      </View>
      <Text className="mt-3 text-center font-sora-semibold text-[15px]" style={{ color: t.text }}>
        {title}
      </Text>
      {body ? (
        <Text
          className="mt-1 text-center font-madefor text-[13px] leading-[19px]"
          style={{ color: t.textMuted }}
        >
          {body}
        </Text>
      ) : null}
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" className="mt-4 active:opacity-70">
          <View className="rounded-full px-4 py-2.5" style={{ backgroundColor: t.brand }}>
            <Text className="font-madefor-semibold text-[13px]" style={{ color: t.brandText }}>
              Try again
            </Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A small "nothing here" line inside a card. */
export function Muted({ t, children }: { t: StaffTheme; children: ReactNode }) {
  return (
    <Text className="pb-3 pt-1 font-madefor text-[13.5px]" style={{ color: t.textMuted }}>
      {children}
    </Text>
  );
}

// ─── Files ──────────────────────────────────────────────────────────────────

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i;
const VIDEO_EXT = /\.(mp4|mov|m4v|webm|3gp)$/i;

const extOf = (f: LeadFile) => {
  const fromName = f.name.split('?')[0];
  if (/\.[a-z0-9]{2,5}$/i.test(fromName)) return fromName;
  return (f.url ?? '').split('?')[0];
};
export const isImage = (f: LeadFile) => IMAGE_EXT.test(extOf(f));
const isVideo = (f: LeadFile) => VIDEO_EXT.test(extOf(f));

/** Opens files in the app's viewers; render `viewer` once in the screen. */
export function useFileViewer() {
  const [doc, setDoc] = useState<ViewerDocument | null>(null);
  const [gallery, setGallery] = useState<{ files: LeadFile[]; index: number } | null>(null);

  const open = useCallback((file: LeadFile, siblings: LeadFile[] = [file]) => {
    if (!file.url) return;
    if (isImage(file) || isVideo(file)) {
      const media = siblings.filter((f) => f.url && (isImage(f) || isVideo(f)));
      setGallery({ files: media, index: Math.max(0, media.indexOf(file)) });
    } else {
      setDoc({ name: file.name, url: file.url });
    }
  }, []);

  const viewer = (
    <>
      <UniversalDocumentViewer
        visible={!!doc}
        file={doc}
        onClose={() => setDoc(null)}
        allowDownload
        allowShare
      />
      <UniversalImageViewer
        visible={!!gallery}
        images={(gallery?.files ?? []).map((f) => ({
          uri: f.url!,
          name: f.name,
          kind: isVideo(f) ? ('video' as const) : ('image' as const),
        }))}
        initialIndex={gallery?.index ?? 0}
        onClose={() => setGallery(null)}
        allowDownload
        allowShare
      />
    </>
  );

  return { open, viewer };
}

export type OpenFile = (file: LeadFile, siblings?: LeadFile[]) => void;

/** Image thumbnails in a grid, other files as rows. */
export function FileList({
  t,
  files,
  onOpen,
  empty = 'No files uploaded.',
}: {
  t: StaffTheme;
  files: LeadFile[];
  onOpen: OpenFile;
  empty?: string;
}) {
  if (!files.length) return <Muted t={t}>{empty}</Muted>;
  const images = files.filter(isImage);
  const others = files.filter((f) => !isImage(f));
  return (
    <View className="pb-2">
      {images.length ? (
        <View className="-mx-1 flex-row flex-wrap pt-1">
          {images.map((f) => (
            <Pressable
              key={String(f.id)}
              onPress={() => onOpen(f, files)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Open ${f.name}`}
              className="w-1/3 p-1 active:opacity-75"
            >
              <Image
                source={f.url ? { uri: f.url } : undefined}
                contentFit="cover"
                transition={150}
                style={{
                  width: '100%',
                  aspectRatio: 1,
                  borderRadius: 14,
                  backgroundColor: t.muted,
                }}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
      {others.map((f, i) => (
        <FileRow
          key={String(f.id)}
          t={t}
          file={f}
          first={i === 0 && !images.length}
          onPress={() => onOpen(f, files)}
        />
      ))}
    </View>
  );
}

function FileRow({
  t,
  file,
  first,
  onPress,
}: {
  t: StaffTheme;
  file: LeadFile;
  first: boolean;
  onPress: () => void;
}) {
  const pdf = /\.pdf$/i.test(extOf(file));
  const c = hueOf(t, pdf ? 'orange' : 'blue');
  const meta = [file.group, file.by ? cleanName(file.by) : null, fmtDate(file.createdAt)]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      onPress={onPress}
      disabled={!file.url}
      accessibilityRole="button"
      accessibilityLabel={`Open ${file.name}`}
      className="active:opacity-70"
    >
      <View
        className="flex-row items-center py-2.5"
        style={first ? undefined : { borderTopWidth: 1, borderTopColor: t.border }}
      >
        <View
          className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: withAlpha(c, t.isDark ? 0.2 : 0.1) }}
        >
          <Glyph d={ICON.file} color={c} size={18} />
        </View>
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="font-madefor-medium text-[14px]"
            style={{ color: t.text }}
          >
            {file.name}
          </Text>
          {meta ? (
            <Text
              numberOfLines={1}
              className="mt-0.5 font-madefor text-[12px]"
              style={{ color: t.textMuted }}
            >
              {meta}
            </Text>
          ) : null}
        </View>
        {file.status ? <StatusBadge t={t} status={file.status} /> : null}
        <Glyph d={G.chevronRight} color={t.textMuted} size={16} />
      </View>
    </Pressable>
  );
}

const STATUS_HUE: Record<string, Hue> = {
  APPROVED: 'green',
  PENDING: 'amber',
  REJECTED: 'orange',
  CHANGES_REQUIRED: 'orange',
};

/** Review status pill (tech check, client review). */
export function StatusBadge({ t, status }: { t: StaffTheme; status: string }) {
  const key = status.toUpperCase();
  const c = hueOf(t, STATUS_HUE[key] ?? 'blue');
  const label = key.charAt(0) + key.slice(1).toLowerCase().replace(/_/g, ' ');
  return (
    <View
      className="mr-2 rounded-md px-1.5 py-0.5"
      style={{ backgroundColor: withAlpha(c, t.isDark ? 0.24 : 0.12) }}
    >
      <Text className="font-madefor-semibold text-[11px]" style={{ color: c }}>
        {label}
      </Text>
    </View>
  );
}
