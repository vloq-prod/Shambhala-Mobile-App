import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';

// Small building blocks shared by the project list and the project tracker.

export const cardShadow = {
  shadowColor: colors.primary,
  shadowOpacity: 0.08,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
};

const chipTones = {
  neutral: 'bg-primary/10 text-primary/70',
  accent: 'bg-secondary/15 text-secondary',
  warning: 'bg-amber-500/15 text-amber-700',
} as const;

export function Chip({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: keyof typeof chipTones;
}) {
  const { isDark, palette } = useTheme();
  const [bg, text] = chipTones[tone].split(' ');
  if (tone === 'neutral' && isDark) {
    return (
      <View className="rounded-full px-3 py-1" style={{ backgroundColor: palette.surfaceMuted }}>
        <Text className="font-madefor-medium text-[12px]" style={{ color: palette.textMuted }}>
          {label}
        </Text>
      </View>
    );
  }
  return (
    <View className={`rounded-full px-3 py-1 ${bg}`}>
      <Text className={`font-madefor-medium text-[12px] ${text}`}>{label}</Text>
    </View>
  );
}

/**
 * Shambhala trademark shown at the end of every signed-in screen. It uses
 * mt-auto, so on short screens (with flexGrow: 1 on the scroll content) it
 * sits at the bottom of the screen.
 */
export function BrandMark({ className = '' }: { className?: string }) {
  const { isDark, palette } = useTheme();
  return (
    <View className={`mt-auto w-full items-center pb-2 pt-12 ${className}`}>
      <View className="mb-5 w-full flex-row items-center gap-3 px-6">
        <View className="h-px flex-1" style={{ backgroundColor: palette.border }} />
        <View className="h-1.5 w-1.5 rotate-45 bg-secondary/60" />
        <View className="h-px flex-1" style={{ backgroundColor: palette.border }} />
      </View>
      <Image
        source={require('@/assets/images/Shambhala-Logo-Web.avif')}
        contentFit="contain"
        tintColor={isDark ? palette.text : undefined}
        accessibilityLabel="Shambhala"
        style={{ width: 120, height: 28, opacity: isDark ? 0.75 : 0.55 }}
      />
    </View>
  );
}

export function Icon({ d, color, size = 20 }: { d: string; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d={d} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export const icons = {
  chevronRight: 'm9 18 6-6-6-6',
  chevronLeft: 'm15 18-6-6 6-6',
  armchair:
    'M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0zM5 18v2M19 18v2',
} as const;
