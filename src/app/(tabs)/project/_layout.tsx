import { Stack } from 'expo-router';

import { useTheme } from '@/providers/theme-provider';

// Projects list -> a project's items, kept inside the Project tab.
export default function ProjectLayout() {
  const { palette } = useTheme();
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.background } }}
    />
  );
}
