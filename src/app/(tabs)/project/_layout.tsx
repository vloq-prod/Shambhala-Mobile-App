import { Stack } from 'expo-router';

import { colors } from '@/constants/theme';

// Projects list -> a project's items, kept inside the Project tab.
export default function ProjectLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
