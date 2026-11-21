import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/constants/theme';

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
  const [bg, text] = chipTones[tone].split(' ');
  return (
    <View className={`rounded-full px-3 py-1 ${bg}`}>
      <Text className={`font-madefor-medium text-[12px] ${text}`}>{label}</Text>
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
