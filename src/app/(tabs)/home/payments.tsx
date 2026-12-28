import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { body, SectionTitle } from '@/components/dashboard';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { PaymentHelpCard, PaymentHistory, PaymentsSummary } from '@/components/payments';
import { BrandMark, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { useProjectDashboard } from '@/lib/dashboard-api';
import { dashboardMock, mockDashboard, type PreviewScenario } from '@/lib/dashboard-mock';
import { IS_DEMO } from '@/lib/demo';
import { useProjectTracker } from '@/lib/projects-api';
import { usePullToRefresh } from '@/lib/use-pull-refresh';
import { useTheme } from '@/providers/theme-provider';

// My Payments for one booking: what's been paid against the booking value.
// Shares the dashboard query, so it opens instantly from Home.
export default function MyPaymentsScreen() {
  const padding = useTabScreenPadding();
  const { palette } = useTheme();
  const { scenario, projectId } = useLocalSearchParams<{
    scenario?: PreviewScenario;
    projectId?: string;
  }>();
  const leadId = Number(projectId);
  const validId = Number.isInteger(leadId) && leadId > 0 ? leadId : undefined;

  const dashboard = useProjectDashboard(validId, !IS_DEMO);
  const tracker = useProjectTracker(validId);
  const data = IS_DEMO
    ? mockDashboard(scenario && scenario in dashboardMock ? scenario : 'production', validId)
    : dashboard.data;

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <ScrollView
        {...tabScrollProps}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ ...padding, paddingHorizontal: 20, flexGrow: 1 }}
        refreshControl={
          IS_DEMO ? undefined : (
            <RefreshControl
              {...usePullToRefresh(() =>
                Promise.all([dashboard.refetch(), tracker.refetch()]),
              )}
            />
          )
        }
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          {/* Header */}
          <View className="mb-5 flex-row items-center gap-3.5">
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
              accessibilityRole="button"
              accessibilityLabel="Back to home"
              hitSlop={6}
              style={{ backgroundColor: palette.surface, borderColor: palette.border }}
              className="h-11 w-11 items-center justify-center rounded-full border active:opacity-60"
            >
              <Icon d={icons.chevronLeft} color={palette.primary} size={20} />
            </Pressable>
            <View className="flex-1">
              <Text
                accessibilityRole="header"
                style={{ color: palette.text }}
                className="font-sora-semibold text-[24px] leading-[30px] tracking-[-0.8px]"
              >
                My Payments
                <Text className="text-secondary">.</Text>
              </Text>
              {data ? (
                <Text numberOfLines={1} className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                  {`${data.project.name} · ${data.project.lead_code}`}
                </Text>
              ) : null}
            </View>
          </View>

          {data ? (
            <>
              <PaymentsSummary payments={data.payments} stages={tracker.data?.stages} />

              <SectionTitle>Payment history</SectionTitle>
              <PaymentHistory
                receipts={data.payments.receipts}
                bookingValue={data.payments.booking_value}
                stages={tracker.data?.stages}
                bookingApproved={data.payments.booking_approved}
              />

              <View className="mt-6">
                <PaymentHelpCard
                  contact={data.team.find((m) => m.role === 'Designer') ?? data.team[0]}
                />
              </View>
            </>
          ) : dashboard.isError || validId === undefined ? (
            <View className="items-center px-6 py-16">
              <Text className="text-center font-madefor text-[15px]" style={{ color: body }}>
                We couldn’t load your payments right now.
              </Text>
              {validId !== undefined ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void dashboard.refetch()}
                  className="mt-4 min-h-11 justify-center rounded-full border border-primary/20 px-5 active:opacity-70"
                >
                  <Text className="font-madefor-medium text-[14px] text-primary">Try again</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View className="items-center py-20">
              <ActivityIndicator color={colors.secondary} />
            </View>
          )}

          <BrandMark />
        </View>
      </ScrollView>
    </View>
  );
}
