import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { type ReactNode, type RefObject, useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import type { StaffTheme } from '@/lib/staff-theme';

// The one bottom sheet for every system-user (staff) screen: gorhom's
// BottomSheetModal with a dimmed backdrop, drag handle, title row and a
// scrollable body. Open with ref.current?.present(), close with dismiss().

export function StaffSheet({
  sheetRef,
  t,
  title,
  subtitle,
  children,
  snapPoints,
  onDismiss,
  showClose = true,
  toolbar,
}: {
  sheetRef: RefObject<BottomSheetModal | null>;
  t: StaffTheme;
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Fixed heights, e.g. ['60%', '92%']. Omit to size to the content. */
  snapPoints?: (string | number)[];
  onDismiss?: () => void;
  showClose?: boolean;
  /** Pinned under the title (search bar, sort chips); the list scrolls below it. */
  toolbar?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.35}
        pressBehavior="close"
      />
    ),
    [],
  );

  return (
    <BottomSheetModal
      ref={sheetRef}
      snapPoints={snapPoints}
      enableDynamicSizing={!snapPoints}
      maxDynamicContentSize={620}
      topInset={insets.top + 8}
      backdropComponent={renderBackdrop}
      onDismiss={onDismiss}
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={{ backgroundColor: t.surface, borderRadius: 28 }}
      handleIndicatorStyle={{ backgroundColor: t.isDark ? '#525252' : '#D4D4D4', width: 40 }}
    >
      <View className="flex-row items-start justify-between px-5 pb-3 pt-1">
        <View className="flex-1 pr-3">
          <Text
            numberOfLines={1}
            className="font-sora-semibold text-[18px] tracking-[-0.4px]"
            style={{ color: t.text }}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text className="mt-0.5 font-madefor text-[13px]" style={{ color: t.textMuted }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {showClose ? (
          <Pressable
            onPress={() => sheetRef.current?.dismiss()}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <View
              className="h-8 w-8 items-center justify-center rounded-full"
              style={{ backgroundColor: t.muted }}
            >
              <Text className="font-madefor-semibold text-[14px]" style={{ color: t.text }}>
                ✕
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>
      {toolbar ? <View className="px-4 pb-2">{toolbar}</View> : null}
      <BottomSheetScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}
      >
        {children}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

// ─── Search + sort for sheet lists ──────────────────────────────────────────

/** Lists longer than this get a search bar. */
export const SEARCH_THRESHOLD = 10;

const SEARCH_ICON = 'm21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z';

export function SheetSearchBar({
  t,
  value,
  onChange,
  placeholder = 'Search',
}: {
  t: StaffTheme;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <View
      className="h-11 flex-row items-center rounded-2xl px-3.5"
      style={{ backgroundColor: t.muted }}
    >
      <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" accessible={false}>
        <Path
          d={SEARCH_ICON}
          stroke={t.textMuted}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <BottomSheetTextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.textMuted}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
        accessibilityLabel={placeholder}
        style={{
          flex: 1,
          marginLeft: 8,
          height: 44,
          color: t.text,
          fontFamily: 'Madefor-Regular',
          fontSize: 15,
        }}
      />
      {value ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(150)}
          exiting={reduced ? undefined : FadeOut.duration(120)}
        >
          <Pressable
            onPress={() => onChange('')}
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
        </Animated.View>
      ) : null}
    </View>
  );
}

export interface SortOption<T> {
  key: string;
  label: string;
  compare: (a: T, b: T) => number;
}

export function SortChips<T>({
  t,
  options,
  value,
  onChange,
}: {
  t: StaffTheme;
  options: SortOption<T>[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <View className="mt-2 flex-row flex-wrap gap-2">
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <View
              className="rounded-full border px-3 py-1.5"
              style={{
                backgroundColor: active ? t.brand : t.surface,
                borderColor: active ? t.brand : t.border,
              }}
            >
              <Text
                className="font-madefor-semibold text-[12px]"
                style={{ color: active ? t.brandText : t.text }}
              >
                {o.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Filters `items` by `query` (matched against `text(item)`) and sorts them by the
 * chosen option. Search shows only when there are more than SEARCH_THRESHOLD items.
 */
export function useSearchSort<T>(
  items: T[],
  text: (item: T) => string,
  sortOptions: SortOption<T>[] = [],
) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState(sortOptions[0]?.key ?? '');
  const searchable = items.length > SEARCH_THRESHOLD;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered =
      q && searchable ? items.filter((i) => text(i).toLowerCase().includes(q)) : items;
    const sorter = sortOptions.find((o) => o.key === sortKey);
    return sorter ? filtered.slice().sort(sorter.compare) : filtered;
    // text/sortOptions are stable per call site in practice
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, query, sortKey, searchable]);

  return { query, setQuery, sortKey, setSortKey, searchable, shown };
}

/**
 * A list row that animates in, out and into its new position when the list is
 * searched or re-sorted. Give it a stable key.
 */
export function AnimatedRow({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      layout={reduced ? undefined : LinearTransition.springify().damping(20).stiffness(180)}
      entering={reduced ? undefined : FadeIn.duration(180)}
      exiting={reduced ? undefined : FadeOut.duration(120)}
    >
      {children}
    </Animated.View>
  );
}

export function NoMatches({ t, query }: { t: StaffTheme; query: string }) {
  return (
    <Animated.View entering={FadeIn.duration(180)} className="items-center py-10">
      <Text className="font-madefor-semibold text-[14px]" style={{ color: t.text }}>
        No matches
      </Text>
      <Text className="mt-1 font-madefor text-[13px]" style={{ color: t.textMuted }}>
        Nothing found for “{query.trim()}”.
      </Text>
    </Animated.View>
  );
}
