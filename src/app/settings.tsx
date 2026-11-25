import Constants from 'expo-constants';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { IS_DEMO } from '@/lib/demo';
import { useAppSelector } from '@/store';

// Settings, opened from Profile. UI only for now: the switches aren't saved yet.
export default function SettingsScreen() {
  const signedIn = useAppSelector((state) => Boolean(state.auth.token));
  const insets = useSafeAreaInsets();
  const [chatPush, setChatPush] = useState(true);
  const [updatesPush, setUpdatesPush] = useState(true);

  if (!signedIn && !IS_DEMO) return <Redirect href="/sign-in" />;

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 20,
          flexGrow: 1,
        }}
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          <View className="mb-6 flex-row items-center gap-3.5">
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
              accessibilityRole="button"
              accessibilityLabel="Back to profile"
              hitSlop={6}
              className="h-11 w-11 items-center justify-center rounded-full border border-primary/10 bg-white active:opacity-60"
            >
              <Icon d={icons.chevronLeft} color={colors.primary} size={20} />
            </Pressable>
            <Text
              accessibilityRole="header"
              className="font-sora-semibold text-[24px] tracking-[-0.8px] text-primary"
            >
              Settings
              <Text className="text-secondary">.</Text>
            </Text>
          </View>

          <Group title="Notifications">
            <ToggleRow
              label="Chat messages"
              hint="When your team replies"
              value={chatPush}
              onChange={setChatPush}
            />
            <ToggleRow
              label="Project updates"
              hint="Stage changes, visits and payments"
              value={updatesPush}
              onChange={setUpdatesPush}
              last
            />
          </Group>

          <Group title="About">
            <View className="flex-row items-center justify-between px-4 py-3.5">
              <Text className="font-madefor-medium text-[15px] text-primary">App version</Text>
              <Text className="font-madefor text-[14px] text-primary/60">
                {Constants.expoConfig?.version ?? '—'}
              </Text>
            </View>
          </Group>

          <BrandMark />
        </View>
      </ScrollView>
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mb-6">
      <Text className="mb-2 px-1 font-madefor-medium text-[12px] uppercase tracking-[1px] text-primary/60">
        {title}
      </Text>
      <View className="overflow-hidden rounded-[20px] border border-primary/10 bg-white">
        {children}
      </View>
    </View>
  );
}

function ToggleRow({
  label,
  hint,
  value,
  onChange,
  last = false,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (v: boolean) => void;
  last?: boolean;
}) {
  return (
    <View
      className={`flex-row items-center gap-3 px-4 py-3 ${last ? '' : 'border-b border-primary/[0.08]'}`}
    >
      <View className="flex-1">
        <Text className="font-madefor-medium text-[15px] text-primary">{label}</Text>
        <Text className="mt-0.5 font-madefor text-[12px] text-primary/60">{hint}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.secondary, false: '#D6CFC9' }}
        thumbColor="#FFFFFF"
        accessibilityLabel={label}
      />
    </View>
  );
}
