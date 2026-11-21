import { ScrollView, Text, View } from 'react-native';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { useAppSelector } from '@/store';
import { colors } from '@/constants/theme';

// Main page shown after sign-in. CRM features will be added here.
export default function HomeScreen() {
  const auth = useAppSelector((state) => state.auth);
  const padding = useTabScreenPadding();

  const isClient = auth.accountType === 'client';
  const name = (isClient ? auth.client?.name : auth.user?.user_name) || 'there';

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <ScrollView
        {...tabScrollProps}
        contentContainerStyle={{
          ...padding,
          paddingHorizontal: 24,
        }}
      >
        <View className="mx-auto w-full max-w-[520px]">
          <Text className="font-madefor text-[15px] text-primary/70">Welcome back,</Text>
          <Text
            accessibilityRole="header"
            className="mt-1 font-sora-semibold text-[30px] leading-[38px] tracking-[-1px] text-primary"
          >
            {name}
            <Text className="text-secondary">.</Text>
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
