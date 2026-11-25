import { ScrollView, Text, View } from 'react-native';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { BrandMark } from '@/components/project-ui';
import { colors } from '@/constants/theme';

// Temporary body for tabs whose screens haven't been built yet.
// Same View > ScrollView structure as the other tab screens so the iOS insets apply.
export function TabPlaceholder({ title }: { title: string }) {
  const padding = useTabScreenPadding();

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <ScrollView {...tabScrollProps} contentContainerStyle={{ ...padding, paddingHorizontal: 24, flexGrow: 1 }}>
        <Text
          accessibilityRole="header"
          className="font-sora-semibold text-[28px] tracking-[-1px] text-primary"
        >
          {title}
          <Text className="text-secondary">.</Text>
        </Text>
        <Text className="mt-24 text-center font-madefor text-[15px] text-primary/60">
          Coming soon
        </Text>
        <BrandMark />
      </ScrollView>
    </View>
  );
}
