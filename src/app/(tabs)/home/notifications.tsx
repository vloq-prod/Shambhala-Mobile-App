import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTabScreenPadding } from '@/components/floating-tab-bar';
import { formatDay } from '@/components/project-tracker';
import { Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { useChatUnreadTotal } from '@/lib/chat-api';
import { pendingAction, useComplaints } from '@/lib/complaints';
import { useProjectDashboard } from '@/lib/dashboard-api';
import {
  useClientProjects,
  useConfirmFinalHandover,
  useConfirmUsableHandover,
  useProjectTracker,
  useProjectUpdates,
} from '@/lib/projects-api';
import { useTheme } from '@/providers/theme-provider';

const STAR_PATH =
  'M12 2.8l2.8 5.7 6.3.9-4.55 4.4 1.08 6.25L12 17.1l-5.63 2.95 1.08-6.25L2.9 9.4l6.3-.9z';
const CHAT_PATH =
  'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z';
const CHECK_PATH = 'M20 6L9 17l-5-5';
const CARD_PATH = 'M2 7h20v12H2zM2 11h20';
const WRENCH_PATH =
  'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z';

function CircleIcon({
  d,
  bg,
  stroke,
}: {
  d: string;
  bg: string;
  stroke: string;
}) {
  return (
    <View
      className="h-11 w-11 items-center justify-center rounded-full"
      style={{ backgroundColor: bg }}
    >
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d={d}
          stroke={stroke}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

export default function NotificationsScreen() {
  const { palette, isDark } = useTheme();
  const padding = useTabScreenPadding();
  const { leadId: leadIdParam } = useLocalSearchParams<{ leadId?: string }>();
  const projects = useClientProjects();
  const parsedLeadId = leadIdParam ? Number(leadIdParam) : NaN;
  const activeId =
    Number.isFinite(parsedLeadId) && parsedLeadId > 0 ? parsedLeadId : projects.data?.[0]?.id;
  const tracker = useProjectTracker(activeId);
  const updates = useProjectUpdates(activeId);
  const confirmUsableMutation = useConfirmUsableHandover(activeId);
  const confirmFinalMutation = useConfirmFinalHandover(activeId);
  const dashboard = useProjectDashboard(activeId);
  const { complaints } = useComplaints();
  const chatUnread = useChatUnreadTotal();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [readIds, setReadIds] = useState<string[]>([]);
  const [dismissedServicing, setDismissedServicing] = useState(false);
  const [dismissedHandover, setDismissedHandover] = useState(false);
  const [dismissedUsableHandover, setDismissedUsableHandover] = useState(false);

  const storageKey = activeId ? `notifications_read:${activeId}` : null;
  useEffect(() => {
    if (!storageKey) return;
    let active = true;
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setReadIds(parsed.map(String));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [storageKey]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const markRead = (ids: string[]) => {
    if (!storageKey || ids.length === 0) return;
    setReadIds((prev) => {
      const next = Array.from(new Set([...prev, ...ids]));
      void AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  };

  const showDesignApproval = Boolean(tracker.data?.client_docs?.review?.can_decide);
  const showSiteReadinessAction = Boolean(
    tracker.data?.current?.key === 'SITE_READINESS' &&
      tracker.data?.site_readiness &&
      !tracker.data.site_readiness.completed,
  );
  const showDispatchPlanningForm = Boolean(tracker.data?.needs_dispatch_planning_details);
  const showUsableHandoverConfirm = Boolean(tracker.data?.needs_usable_handover_confirmation);
  const showFinalHandoverConfirm = Boolean(tracker.data?.needs_final_handover_confirmation);
  const showPaymentReminder = Boolean(tracker.data?.is_so_value_received);
  const showSiteReadinessPaymentReminder =
    tracker.data?.current?.key === 'SITE_READINESS';
  const showServicing = Boolean(tracker.data?.can_give_servicing_feedback) && !dismissedServicing;
  const showHandover = Boolean(tracker.data?.can_give_handover_feedback) && !dismissedHandover;
  const showUsableHandover =
    Boolean(tracker.data?.can_give_usable_handover_feedback) && !dismissedUsableHandover;
  const actionableComplaints = useMemo(
    () =>
      complaints
        .map((complaint) => ({ complaint, action: pendingAction(complaint) }))
        .filter((x): x is { complaint: (typeof complaints)[number]; action: string } =>
          Boolean(x.action),
        ),
    [complaints],
  );
  const openComplaintsCount = complaints.filter(
    (c) => !['closed', 'cancelled', 'not_approved', 'resolved_remotely'].includes(c.status),
  ).length;
  const isHandedOver = Boolean(
    tracker.data?.project.completed || tracker.data?.current?.key === 'SERVICING',
  );
  const isPaidFull = Boolean(
    dashboard.data &&
      dashboard.data.payments.paid > 0 &&
      dashboard.data.payments.remaining <= 0,
  );

  const stageItems = useMemo(() => updates.data ?? [], [updates.data]);
  const unreadStageItems = useMemo(
    () => stageItems.filter((u) => !readSet.has(u.id)),
    [stageItems, readSet],
  );
  const visibleStageItems = filter === 'unread' ? unreadStageItems : stageItems;

  const hasToday =
    showDesignApproval ||
    showSiteReadinessAction ||
    showDispatchPlanningForm ||
    showUsableHandoverConfirm ||
    showFinalHandoverConfirm ||
    showPaymentReminder ||
    showSiteReadinessPaymentReminder ||
    showServicing ||
    showHandover ||
    showUsableHandover ||
    actionableComplaints.length > 0 ||
    chatUnread > 0;
  const actionUnreadCount =
    Number(showDesignApproval) +
    Number(showSiteReadinessAction) +
    Number(showDispatchPlanningForm) +
    Number(showUsableHandoverConfirm) +
    Number(showFinalHandoverConfirm) +
    Number(showPaymentReminder) +
    Number(showSiteReadinessPaymentReminder) +
    Number(showServicing) +
    Number(showHandover) +
    Number(showUsableHandover) +
    actionableComplaints.length +
    Number(chatUnread > 0);
  const totalUnreadCount = actionUnreadCount + unreadStageItems.length;
  const hasStages = visibleStageItems.length > 0;
  const hasYesterday = filter === 'all' && (isHandedOver || isPaidFull);
  const hasEarlier = filter === 'all' && openComplaintsCount > 0;
  const hasAny = hasToday || hasStages || hasYesterday || hasEarlier;

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ ...padding, paddingHorizontal: 20, flexGrow: 1 }}
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          <View className="mb-4 flex-row items-center justify-between pt-2">
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={8}
              style={{
                backgroundColor: palette.surface,
                borderWidth: 1,
                borderColor: palette.border,
              }}
              className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
            >
              <Icon d={icons.chevronLeft} color={palette.primary} size={20} />
            </Pressable>
            <Text style={{ color: palette.text }} className="font-sora-semibold text-[18px]">Notifications</Text>
            <View className="h-10 w-10" />
          </View>

          <View className="mb-3 flex-row items-center justify-between gap-2">
            <View className="flex-row gap-2">
              {(['all', 'unread'] as const).map((tab) => {
                const active = filter === tab;
                return (
                  <Pressable
                    key={tab}
                    onPress={() => setFilter(tab)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    className="rounded-full px-4 py-1.5"
                    style={{
                      backgroundColor: active
                        ? 'rgba(226,88,39,0.16)'
                        : palette.surfaceMuted,
                    }}
                  >
                    <Text
                      className="font-madefor-semibold text-[13px]"
                      style={{ color: active ? colors.secondary : palette.textMuted }}
                    >
                      {tab === 'all'
                        ? 'All'
                        : `Unread${totalUnreadCount ? ` ${totalUnreadCount}` : ''}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {unreadStageItems.length > 0 ? (
              <Pressable
                onPress={() => markRead(stageItems.map((u) => u.id))}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text className="font-madefor-medium text-[12px] text-secondary">
                  Mark all read
                </Text>
              </Pressable>
            ) : null}
          </View>

          {!hasAny ? (
            <View
              style={{
                backgroundColor: palette.surface,
                borderWidth: 1,
                borderColor: palette.border,
              }}
              className="mt-8 rounded-[20px] p-6"
            >
              <Text style={{ color: palette.textMuted }} className="text-center font-madefor text-[14px]">
                {filter === 'unread'
                  ? "You're all caught up! No unread notifications."
                  : "You're all caught up! No new notifications."}
              </Text>
            </View>
          ) : null}

          {hasToday ? (
            <View className="mt-2">
              <Text style={{ color: palette.textMuted }} className="mb-2 font-madefor-medium text-[12px]">Today</Text>
              <View
                style={{
                  backgroundColor: palette.surface,
                  borderWidth: 1,
                  borderColor: palette.border,
                }}
                className="overflow-hidden rounded-[20px]"
              >
                {showDesignApproval && activeId !== undefined ? (
                  <View className="p-4">
                    <View className="flex-row items-start gap-3">
                      <CircleIcon
                        d={CHECK_PATH}
                        bg="rgba(226, 88, 39, 0.12)"
                        stroke={colors.secondary}
                      />
                      <View className="flex-1">
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: '/project/client-approval/[leadId]',
                              params: { leadId: String(activeId) },
                            })
                          }
                        >
                          <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                            Review &amp; approve designs
                          </Text>
                          <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                            Your presentation and design selections are ready for your review and approval.
                          </Text>
                        </Pressable>
                        <View className="mt-3 flex-row gap-2.5">
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: '/project/client-approval/[leadId]',
                                params: { leadId: String(activeId) },
                              })
                            }
                            className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-white">
                              Review designs
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                ) : null}

                {showDesignApproval &&
                (showSiteReadinessAction ||
                  showDispatchPlanningForm ||
                  showUsableHandoverConfirm ||
                  showFinalHandoverConfirm ||
                  showPaymentReminder ||
                  showSiteReadinessPaymentReminder ||
                  showUsableHandover ||
                  showHandover ||
                  showServicing ||
                  actionableComplaints.length > 0 ||
                  chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {showSiteReadinessAction && activeId !== undefined ? (
                  <View className="p-4">
                    <View className="flex-row items-start gap-3">
                      <CircleIcon
                        d={CHECK_PATH}
                        bg="rgba(226, 88, 39, 0.12)"
                        stroke={colors.secondary}
                      />
                      <View className="flex-1">
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: '/project/site-readiness/[leadId]',
                              params: { leadId: String(activeId) },
                            })
                          }
                        >
                          <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                            Confirm site readiness
                          </Text>
                          <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                            Review and update the site readiness checklist so delivery and installation can proceed smoothly.
                          </Text>
                        </Pressable>
                        <View className="mt-3 flex-row gap-2.5">
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: '/project/site-readiness/[leadId]',
                                params: { leadId: String(activeId) },
                              })
                            }
                            className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-white">
                              Open Checklist
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                ) : null}

                {showSiteReadinessAction &&
                (showDispatchPlanningForm ||
                  showUsableHandoverConfirm ||
                  showFinalHandoverConfirm ||
                  showPaymentReminder ||
                  showSiteReadinessPaymentReminder ||
                  showUsableHandover ||
                  showHandover ||
                  showServicing ||
                  actionableComplaints.length > 0 ||
                  chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {actionableComplaints.map(({ complaint, action }, index) => (
                  <View key={`complaint-action-${complaint.id}`}>
                    <View className="p-4">
                      <View className="flex-row items-start gap-3">
                        <CircleIcon
                          d={WRENCH_PATH}
                          bg="rgba(226, 88, 39, 0.12)"
                          stroke={colors.secondary}
                        />
                        <View className="flex-1">
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: '/home/complaints/[id]',
                                params: { id: String(complaint.id) },
                              })
                            }
                          >
                            <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                              {action}
                            </Text>
                            <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                              {`${complaint.code} · ${complaint.category}`}
                            </Text>
                          </Pressable>
                          <View className="mt-3 flex-row gap-2.5">
                            <Pressable
                              onPress={() =>
                                router.push({
                                  pathname: '/home/complaints/[id]',
                                  params: { id: String(complaint.id) },
                                })
                              }
                              className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                            >
                              <Text className="font-madefor-semibold text-[13px] text-white">
                                Open complaint
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    </View>
                    {index < actionableComplaints.length - 1 ||
                    showDispatchPlanningForm ||
                    showUsableHandoverConfirm ||
                    showFinalHandoverConfirm ||
                    showPaymentReminder ||
                    showSiteReadinessPaymentReminder ||
                    showUsableHandover ||
                    showHandover ||
                    showServicing ||
                    chatUnread > 0 ? (
                      <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                    ) : null}
                  </View>
                ))}

                {showDispatchPlanningForm && activeId !== undefined ? (
                  <View className="p-4">
                    <View className="flex-row items-start gap-3">
                      <CircleIcon
                        d={CHECK_PATH}
                        bg="rgba(226, 88, 39, 0.12)"
                        stroke={colors.secondary}
                      />
                      <View className="flex-1">
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: '/project/dispatch-planning/[leadId]',
                              params: { leadId: String(activeId) },
                            })
                          }
                        >
                          <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                            Fill dispatch planning form
                          </Text>
                          <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                            Please confirm your preferred dispatch date, lift availability, and on-site contact details.
                          </Text>
                        </Pressable>
                        <View className="mt-3 flex-row gap-2.5">
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: '/project/dispatch-planning/[leadId]',
                                params: { leadId: String(activeId) },
                              })
                            }
                            className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-white">
                              Fill form
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                ) : null}

                {showDispatchPlanningForm &&
                (showUsableHandoverConfirm ||
                  showFinalHandoverConfirm ||
                  showPaymentReminder ||
                  showSiteReadinessPaymentReminder ||
                  showUsableHandover ||
                  showHandover ||
                  showServicing ||
                  chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {showUsableHandoverConfirm && activeId !== undefined ? (
                  <View className="p-4">
                    <View className="flex-row items-start gap-3">
                      <CircleIcon
                        d={CHECK_PATH}
                        bg="rgba(226, 88, 39, 0.12)"
                        stroke={colors.secondary}
                      />
                      <View className="flex-1">
                        <Pressable
                          onPress={() =>
                            router.navigate({
                              pathname: '/project/[leadId]',
                              params: { leadId: String(activeId), focus: 'usable_handover' },
                            })
                          }
                        >
                          <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                            Confirm Usable Handover
                          </Text>
                          <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                            Usable handover is complete. Please confirm to proceed to Final Handover.
                          </Text>
                        </Pressable>
                        <View className="mt-3 flex-row gap-2.5">
                          <Pressable
                            disabled={confirmUsableMutation.isPending}
                            onPress={() => confirmUsableMutation.mutate()}
                            className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-white">
                              {confirmUsableMutation.isPending ? 'Confirming...' : 'Confirm'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                ) : null}

                {showUsableHandoverConfirm &&
                (showFinalHandoverConfirm ||
                  showPaymentReminder ||
                  showSiteReadinessPaymentReminder ||
                  showUsableHandover ||
                  showHandover ||
                  showServicing ||
                  chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {showFinalHandoverConfirm && activeId !== undefined ? (
                  <View className="p-4">
                    <View className="flex-row items-start gap-3">
                      <CircleIcon
                        d={CHECK_PATH}
                        bg="rgba(226, 88, 39, 0.12)"
                        stroke={colors.secondary}
                      />
                      <View className="flex-1">
                        <Pressable
                          onPress={() =>
                            router.navigate({
                              pathname: '/project/handover/[leadId]',
                              params: { leadId: String(activeId) },
                            })
                          }
                        >
                          <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                            Confirm Final Handover
                          </Text>
                          <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                            Final handover is complete. Please confirm to share your handover feedback.
                          </Text>
                        </Pressable>
                        <View className="mt-3 flex-row gap-2.5">
                          <Pressable
                            disabled={confirmFinalMutation.isPending}
                            onPress={() => confirmFinalMutation.mutate()}
                            className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-white">
                              {confirmFinalMutation.isPending ? 'Confirming...' : 'Confirm'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                ) : null}

                {showFinalHandoverConfirm &&
                (showPaymentReminder ||
                  showSiteReadinessPaymentReminder ||
                  showUsableHandover ||
                  showHandover ||
                  showServicing ||
                  chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {showSiteReadinessPaymentReminder && activeId !== undefined ? (
                  <Pressable
                    onPress={() =>
                      router.navigate({
                        pathname: '/project/site-readiness/[leadId]',
                        params: { leadId: String(activeId) },
                      })
                    }
                    className="flex-row items-center gap-3 p-4 active:opacity-80"
                  >
                    <CircleIcon
                      d={CARD_PATH}
                      bg="rgba(226, 88, 39, 0.12)"
                      stroke={colors.secondary}
                    />
                    <View className="flex-1">
                      <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                        Payment Reminder · 30% Site Readiness
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                        Your project is ready for Site Readiness. Tap to open.
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                {showSiteReadinessPaymentReminder &&
                (showPaymentReminder || showUsableHandover || showHandover || showServicing || chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {showPaymentReminder ? (
                  <View className="flex-row items-center gap-3 p-4">
                    <CircleIcon
                      d={CARD_PATH}
                      bg="rgba(226, 88, 39, 0.12)"
                      stroke={colors.secondary}
                    />
                    <View className="flex-1">
                      <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                        Payment Reminder · 60% Payment
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                        Please complete your 60% payment.
                      </Text>
                    </View>
                  </View>
                ) : null}

                {showPaymentReminder &&
                (showUsableHandover || showHandover || showServicing || chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {showUsableHandover && activeId !== undefined ? (
                  <View className="p-4">
                    <View className="flex-row items-start gap-3">
                      <CircleIcon
                        d={STAR_PATH}
                        bg="rgba(226, 88, 39, 0.12)"
                        stroke={colors.secondary}
                      />
                      <View className="flex-1">
                        <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                          Share your usable handover feedback
                        </Text>
                        <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                          Tap to rate your usable handover experience.
                        </Text>
                        <View className="mt-3 flex-row gap-2.5">
                          <Pressable
                            onPress={() =>
                              router.navigate({
                                pathname: '/project/[leadId]',
                                params: { leadId: String(activeId), focus: 'usable_handover' },
                              })
                            }
                            className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-white">
                              Rate now
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setDismissedUsableHandover(true)}
                            className="rounded-[12px] border border-secondary/40 px-5 py-2.5 active:opacity-80"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-secondary">
                              Later
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                ) : null}

                {showUsableHandover && (showHandover || showServicing || chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {showHandover && activeId !== undefined ? (
                  <View className="p-4">
                    <View className="flex-row items-start gap-3">
                      <CircleIcon
                        d={STAR_PATH}
                        bg="rgba(226, 88, 39, 0.12)"
                        stroke={colors.secondary}
                      />
                      <View className="flex-1">
                        <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                          Share your final handover feedback
                        </Text>
                        <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                          Tap to rate your final handover experience.
                        </Text>
                        <View className="mt-3 flex-row gap-2.5">
                          <Pressable
                            onPress={() =>
                              router.navigate({
                                pathname: '/project/[leadId]',
                                params: { leadId: String(activeId), focus: 'handover' },
                              })
                            }
                            className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-white">
                              Rate now
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setDismissedHandover(true)}
                            className="rounded-[12px] border border-secondary/40 px-5 py-2.5 active:opacity-80"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-secondary">
                              Later
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                ) : null}

                {showHandover && (showServicing || chatUnread > 0) ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {showServicing && activeId !== undefined ? (
                  <View className="p-4">
                    <View className="flex-row items-start gap-3">
                      <CircleIcon
                        d={STAR_PATH}
                        bg="rgba(226, 88, 39, 0.12)"
                        stroke={colors.secondary}
                      />
                      <View className="flex-1">
                        <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                          Share your servicing feedback
                        </Text>
                        <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                          Tap to rate your servicing experience.
                        </Text>
                        <View className="mt-3 flex-row gap-2.5">
                          <Pressable
                            onPress={() =>
                              router.navigate({
                                pathname: '/project/[leadId]',
                                params: { leadId: String(activeId), focus: 'servicing' },
                              })
                            }
                            className="rounded-[12px] bg-secondary px-5 py-2.5 active:opacity-85"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-white">
                              Rate now
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setDismissedServicing(true)}
                            className="rounded-[12px] border border-secondary/40 px-5 py-2.5 active:opacity-80"
                          >
                            <Text className="font-madefor-semibold text-[13px] text-secondary">
                              Later
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                ) : null}

                {showServicing && chatUnread > 0 ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {chatUnread > 0 ? (
                  <Pressable
                    onPress={() => router.navigate('/chats')}
                    className="flex-row items-center gap-3 p-4 active:opacity-80"
                  >
                    <CircleIcon
                      d={CHAT_PATH}
                      bg="rgba(226, 88, 39, 0.12)"
                      stroke={colors.secondary}
                    />
                    <View className="flex-1">
                      <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                        New messages in Chats
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                        You have {chatUnread} unread message{chatUnread > 1 ? 's' : ''}.
                      </Text>
                    </View>
                    <View className="h-6 min-w-6 items-center justify-center rounded-full bg-secondary px-1.5">
                      <Text className="font-madefor-semibold text-[11px] text-white">
                        {chatUnread}
                      </Text>
                    </View>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {hasStages && activeId !== undefined ? (
            <View className="mt-5">
              <Text style={{ color: palette.textMuted }} className="mb-2 font-madefor-medium text-[12px]">
                Stage updates
              </Text>
              <View
                style={{
                  backgroundColor: palette.surface,
                  borderWidth: 1,
                  borderColor: palette.border,
                }}
                className="overflow-hidden rounded-[20px]"
              >
                {visibleStageItems.map((item, idx) => {
                  const isUnread = !readSet.has(item.id);
                  return (
                    <View key={item.id}>
                      {idx > 0 ? (
                        <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                      ) : null}
                      <Pressable
                        onPress={() => {
                          markRead([item.id]);
                          router.push({
                            pathname: '/project/updates/[leadId]',
                            params: { leadId: String(activeId) },
                          });
                        }}
                        className="flex-row items-center gap-3 p-4 active:opacity-80"
                      >
                        <CircleIcon
                          d={CHECK_PATH}
                          bg={
                            isUnread
                              ? 'rgba(226, 88, 39, 0.14)'
                              : isDark
                                ? 'rgba(255,255,255,0.08)'
                                : palette.surfaceMuted
                          }
                          stroke={isUnread ? colors.secondary : palette.textMuted}
                        />
                        <View className="flex-1">
                          <Text
                            style={{ color: palette.text }}
                            className="font-sora-semibold text-[14px]"
                          >
                            {item.title}
                          </Text>
                          <Text
                            style={{ color: palette.textMuted }}
                            className="mt-0.5 font-madefor text-[12px]"
                          >
                            {[item.stage_name, formatDay(item.at)]
                              .filter(Boolean)
                              .join(' · ')}
                          </Text>
                        </View>
                        {isUnread ? (
                          <View
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: colors.secondary }}
                          />
                        ) : null}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {hasYesterday ? (
            <View className="mt-5">
              <Text style={{ color: palette.textMuted }} className="mb-2 font-madefor-medium text-[12px]">
                Project Updates
              </Text>
              <View
                style={{
                  backgroundColor: palette.surface,
                  borderWidth: 1,
                  borderColor: palette.border,
                }}
                className="overflow-hidden rounded-[20px]"
              >
                {isHandedOver && activeId !== undefined ? (
                  <Pressable
                    onPress={() => router.push(`/project/${activeId}` as never)}
                    className="flex-row items-center gap-3 p-4 active:opacity-80"
                  >
                    <CircleIcon
                      d={CHECK_PATH}
                      bg={isDark ? 'rgba(34,197,94,0.18)' : '#DCFCE7'}
                      stroke={isDark ? '#4ADE80' : '#15803D'}
                    />
                    <View className="flex-1">
                      <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                        Project handed over
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                        All {tracker.data?.project.milestones_total ?? 12} milestones completed.
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                {isHandedOver && isPaidFull ? (
                  <View style={{ backgroundColor: palette.border }} className="mx-4 h-[1px]" />
                ) : null}

                {isPaidFull ? (
                  <Pressable
                    onPress={() => router.push('/home/payments' as never)}
                    className="flex-row items-center gap-3 p-4 active:opacity-80"
                  >
                    <CircleIcon
                      d={CARD_PATH}
                      bg={isDark ? 'rgba(34,197,94,0.18)' : '#DCFCE7'}
                      stroke={isDark ? '#4ADE80' : '#15803D'}
                    />
                    <View className="flex-1">
                      <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                        Payment complete
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                        100% of total payment received.
                      </Text>
                    </View>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {hasEarlier ? (
            <View className="mt-5">
              <Text style={{ color: palette.textMuted }} className="mb-2 font-madefor-medium text-[12px]">
                Complaints
              </Text>
              <View
                style={{
                  backgroundColor: palette.surface,
                  borderWidth: 1,
                  borderColor: palette.border,
                }}
                className="overflow-hidden rounded-[20px]"
              >
                <Pressable
                  onPress={() => router.push('/home/complaints' as never)}
                  className="flex-row items-center gap-3 p-4 active:opacity-80"
                >
                  <CircleIcon
                    d={WRENCH_PATH}
                    bg="rgba(226, 88, 39, 0.12)"
                    stroke={colors.secondary}
                  />
                  <View className="flex-1">
                    <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                      Complaint open
                    </Text>
                    <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
                      {openComplaintsCount} open complaint{openComplaintsCount > 1 ? 's' : ''}. Tap to
                      view status.
                    </Text>
                  </View>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
