import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { cIcons, ComplaintCard, ScreenHeader } from '@/components/complaints';
import { body } from '@/components/dashboard';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { BrandMark, Icon } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { isOpen, useComplaints } from '@/lib/complaints';
import { useTheme } from '@/providers/theme-provider';

// My Complaints: open ones first, closed ones kept as history.
export default function ComplaintsScreen() {
  const padding = useTabScreenPadding();
  const { palette } = useTheme();
  const { complaints, loading, error, refresh } = useComplaints();
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'open' | 'history'>('open');
  const open = complaints.filter(isOpen);
  const history = complaints.filter((c) => !isOpen(c));
  const list = tab === 'open' ? open : history;

  const raise = () => router.push('/home/complaints/new');

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <ScrollView
        {...tabScrollProps}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ ...padding, paddingHorizontal: 20, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.secondary}
            colors={[colors.secondary]}
            progressBackgroundColor={palette.surface}
            onRefresh={() => {
              setRefreshing(true);
              refresh();
              setTimeout(() => setRefreshing(false), 800);
            }}
          />
        }
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          <ScreenHeader
            title="My Complaints"
            subtitle="Raise an issue and track it till it’s resolved"
            onBack={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
          />

          <Pressable
            onPress={raise}
            accessibilityRole="button"
            className="mb-2 self-end flex-row items-center gap-1 px-1 py-1 active:opacity-70"
          >
            <Text className="font-sora-semibold text-[12px] text-secondary">Raise complaint</Text>
            <Icon d={cIcons.plus} color={colors.secondary} size={12} />
          </Pressable>

          <View
            className="mb-4 flex-row gap-1.5 rounded-full p-1"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            {(
              [
                { key: 'open', label: `Open (${open.length})` },
                { key: 'history', label: `History (${history.length})` },
              ] as const
            ).map((t) => {
              const active = t.key === tab;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setTab(t.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  className="flex-1 items-center rounded-full py-2.5"
                  style={active ? { backgroundColor: colors.secondary } : undefined}
                >
                  <Text
                    className="font-madefor-semibold text-[13px]"
                    style={{ color: active ? '#FFFFFF' : palette.textMuted }}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {loading && !complaints.length ? (
            <ActivityIndicator className="mt-10" color={colors.secondary} />
          ) : error && !complaints.length ? (
            <View className="items-center px-6 py-14">
              <Text className="text-center font-madefor text-[14px]" style={{ color: palette.textMuted }}>
                {error}
              </Text>
              <Pressable onPress={refresh} accessibilityRole="button" className="mt-3 py-2">
                <Text className="font-madefor-semibold text-[14px] text-secondary">Try again</Text>
              </Pressable>
            </View>
          ) : list.length ? (
            list.map((c) => (
              <ComplaintCard
                key={c.id}
                complaint={c}
                onPress={() =>
                  router.push({
                    pathname: '/home/complaints/[id]',
                    params: { id: String(c.id) },
                  })
                }
              />
            ))
          ) : (
            <View className="items-center px-6 py-14">
              <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-primary/5">
                <Icon d={cIcons.check} color="#22C55E" size={28} />
              </View>
              <Text className="font-sora-semibold text-[16px] text-primary">
                {tab === 'open' ? 'No open complaints' : 'No past complaints'}
              </Text>
              <Text
                className="mt-1 text-center font-madefor text-[14px] leading-[20px]"
                style={{ color: body }}
              >
                {tab === 'open'
                  ? 'If something needs fixing, raise a complaint and we’ll take care of it.'
                  : 'Closed complaints will be kept here for reference.'}
              </Text>
            </View>
          )}

          <BrandMark />
        </View>
      </ScrollView>
    </View>
  );
}
