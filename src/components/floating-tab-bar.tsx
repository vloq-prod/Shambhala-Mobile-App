import { router, usePathname } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { type ColorValue, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';

const BAR_HEIGHT = 66;
const BAR_GAP = 12;
const BAR_PADDING = 6;
const TAB_GAP = 4;
const SPRING_CONFIG = { damping: 20, stiffness: 220, mass: 0.8 };

/**
 * Spread onto every tab screen's ScrollView/FlashList. On iOS UIKit insets the scroll content
 * for the status bar and native tab bar (`contentInsetAdjustmentBehavior`); on Android the
 * padding clears the status bar and the floating bar below.
 */
export const tabScrollProps = { contentInsetAdjustmentBehavior: 'automatic' } as const;

export function useTabScreenPadding() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios'
    ? { paddingTop: 14, paddingBottom: 24 }
    : {
        paddingTop: insets.top + 14,
        paddingBottom: BAR_HEIGHT + Math.max(insets.bottom, BAR_GAP) + 16,
      };
}

/** Android tab bar: a floating pill with a sliding active indicator. */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const isStageDetailRoute = /^\/project\/[^/]+\/\d+$/.test(pathname);

  const { isDark, palette } = useTheme();
  const [barWidth, setBarWidth] = useState(0);
  const count = state.routes.length;
  const tabWidth =
    barWidth > 0 && count > 0
      ? (barWidth - BAR_PADDING * 2 - TAB_GAP * (count - 1)) / count
      : 0;

  const pillX = useSharedValue(0);

  useEffect(() => {
    if (tabWidth <= 0) return;
    const target = state.index * (tabWidth + TAB_GAP);
    pillX.value = withSpring(target, SPRING_CONFIG);
  }, [state.index, tabWidth, pillX]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
  }));

  const darkBarBg = '#2B211C';
  const barBg = isDark ? darkBarBg : colors.background;

  const items = state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const focused = index === state.index;
    const label = options.title ?? route.name;
    const color = focused
      ? isDark
        ? '#FFFFFF'
        : colors.secondary
      : isDark
        ? 'rgba(245, 239, 234, 0.72)'
        : palette.textMuted;

    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (event.defaultPrevented) return;
      if (!focused) {
        navigateToTab(route.key);
      } else if (route.name === 'project' && router.canDismiss()) {
        router.dismissAll();
      }
    };

    return (
      <TabBarItem
        key={route.key}
        label={label}
        index={index}
        total={count}
        focused={focused}
        isDark={isDark}
        color={color}
        icon={options.tabBarIcon?.({ focused, color, size: 22 })}
        badge={options.tabBarBadge}
        badgeBorderColor={focused && isDark ? colors.secondary : barBg}
        onPress={onPress}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
      />
    );
  });

  if (isStageDetailRoute) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: Math.max(insets.bottom, BAR_GAP) }]}
    >
      <View
        style={[
          styles.bar,
          styles.solidBar,
          {
            backgroundColor: barBg,
            borderColor: isDark ? 'rgba(245, 239, 234, 0.16)' : palette.border,
            shadowColor: isDark ? '#000000' : colors.primary,
            shadowOpacity: isDark ? 0.42 : 0.16,
          },
        ]}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {tabWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activePill,
              {
                width: tabWidth,
                height: BAR_HEIGHT - BAR_PADDING * 2,
                backgroundColor: isDark ? colors.secondary : 'rgba(226, 88, 39, 0.2)',
              },
              pillStyle,
            ]}
          />
        ) : null}
        {items}
      </View>
    </View>
  );
}

function TabBarItem({
  label,
  index,
  total,
  focused,
  isDark,
  color,
  icon,
  badge,
  badgeBorderColor,
  onPress,
  onLongPress,
}: {
  label: string;
  index: number;
  total: number;
  focused: boolean;
  isDark: boolean;
  color: ColorValue;
  icon: React.ReactNode;
  badge: string | number | undefined;
  badgeBorderColor: string;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const scale = useSharedValue(focused ? 1.08 : 1);

  useEffect(() => {
    scale.value = withSpring(focused ? 1.08 : 1, SPRING_CONFIG);
  }, [focused, scale]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      role="tab"
      accessibilityLabel={`${label}, tab, ${index + 1} of ${total}`}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      className="flex-1 items-center justify-center gap-1 rounded-full active:opacity-70"
    >
      <Animated.View style={iconStyle}>
        {icon}
        {badge !== undefined ? (
          <View
            className="absolute -right-2.5 -top-1.5 h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 px-1"
            style={{
              backgroundColor: focused && isDark ? '#FFFFFF' : colors.secondary,
              borderColor: badgeBorderColor,
            }}
          >
            <Text
              className="font-madefor-bold text-[10px]"
              style={{ color: focused && isDark ? colors.secondary : '#FFFFFF' }}
            >
              {String(badge)}
            </Text>
          </View>
        ) : null}
      </Animated.View>
      <Text
        numberOfLines={1}
        style={{ color }}
        className={`text-[11px] ${focused ? 'font-madefor-semibold' : 'font-madefor-medium'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const iconPaths = {
  home: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  project:
    'M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83ZM2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17',
  chats: 'M7.9 20A9 9 0 1 0 4 16.1L2 22ZM8 10h8M8 14h5',
  settings:
    'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
} as const;

export function TabIcon({
  name,
  color,
  size = 22,
}: {
  name: keyof typeof iconPaths;
  color: ColorValue;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d={iconPaths[name]}
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  // Absolutely positioned so screen content scrolls underneath the bar.
  wrapper: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: {
    width: '100%',
    maxWidth: 520,
    height: BAR_HEIGHT,
    flexDirection: 'row',
    padding: BAR_PADDING,
    gap: TAB_GAP,
    borderRadius: BAR_HEIGHT / 2,
    overflow: 'hidden',
  },
  activePill: {
    position: 'absolute',
    left: BAR_PADDING,
    top: BAR_PADDING,
    borderRadius: (BAR_HEIGHT - BAR_PADDING * 2) / 2,
    backgroundColor: 'rgba(226, 88, 39, 0.2)',
  },
  solidBar: {
    backgroundColor: colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(73,54,48,0.12)',
    shadowColor: colors.primary,
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
});
