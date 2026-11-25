import { Stack } from 'expo-router';

import { colors } from '@/constants/theme';

// Home dashboard -> its detail screens (My Payments), kept inside the Home tab.
export default function HomeLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
