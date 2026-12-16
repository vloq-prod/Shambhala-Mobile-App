import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTabScreenPadding } from '@/components/floating-tab-bar';
import { Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { useChatUnreadTotal } from '@/lib/chat-api';
import { useComplaints } from '@/lib/complaints';
import { useProjectDashboard } from '@/lib/dashboard-api';
import {
  useClientProjects,
  useConfirmUsableHandover,
  useProjectTracker,
} from '@/lib/projects-api';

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
  const padding = useTabScreenPadding();
  const projects = useClientProjects();
  const activeId = projects.data?.[0]?.id;
  const tracker = useProjectTracker(activeId);
  const confirmUsableMutation = useConfirmUsableHandover(activeId);
  const dashboard = useProjectDashboard(activeId);
  const { complaints } = useComplaints();
  const chatUnread = useChatUnreadTotal();
  const [dismissedServicing, setDismissedServicing] = useState(false);
  const [dismissedHandover, setDismissedHandover] = useState(false);
  const [dismissedUsableHandover, setDismissedUsableHandover] = useState(false);

  const showUsableHandoverConfirm = Boolean(tracker.data?.needs_usable_handover_confirmation);
  const showPaymentReminder = tracker.data?.current?.key === 'CLIENT_APPROVAL';
  const showSiteReadinessPaymentReminder =
    tracker.data?.current?.key === 'SITE_READINESS' ||
    (tracker.data?.stages?.find((s) => s.key === 'PRODUCTION')?.status === 'COMPLETED' &&
      tracker.data?.stages?.find((s) => s.key === 'SITE_READINESS')?.status !== 'COMPLETED');
  const showServicing = Boolean(tracker.data?.can_give_servicing_feedback) && !dismissedServicing;
  const showHandover = Boolean(tracker.data?.can_give_handover_feedback) && !dismissedHandover;
  const showUsableHandover =
    Boolean(tracker.data?.can_give_usable_handover_feedback) && !dismissedUsableHandover;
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

  const hasToday =
    showUsableHandoverConfirm ||
    showPaymentReminder ||
    showSiteReadinessPaymentReminder ||
    showServicing ||
    showHandover ||
    showUsableHandover ||
    chatUnread > 0;
  const hasYesterday = isHandedOver || isPaidFull;
  const hasEarlier = openComplaintsCount > 0;
  const hasAny = hasToday || hasYesterday || hasEarlier;

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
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
              className="h-10 w-10 items-center justify-center rounded-full border border-primary/10 bg-white active:opacity-70"
            >
              <Icon d={icons.chevronLeft} color={colors.primary} size={20} />
            </Pressable>
            <Text className="font-sora-semibold text-[18px] text-primary">Notifications</Text>
            <View className="h-10 w-10" />
          </View>

          {!hasAny ? (
            <View className="mt-8 rounded-[20px] border border-primary/10 bg-white p-6">
              <Text className="text-center font-madefor text-[14px] text-primary/70">
                You&apos;re all caught up! No new notifications.
              </Text>
            </View>
          ) : null}

          {hasToday ? (
            <View className="mt-2">
              <Text className="mb-2 font-madefor-medium text-[12px] text-primary/60">Today</Text>
              <View className="overflow-hidden rounded-[20px] border border-primary/10 bg-white">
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
                          <Text className="font-sora-semibold text-[15px] text-primary">
                            Confirm Usable Handover
                          </Text>
                          <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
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
                (showPaymentReminder ||
                  showSiteReadinessPaymentReminder ||
                  showUsableHandover ||
                  showHandover ||
                  showServicing ||
                  chatUnread > 0) ? (
                  <View className="mx-4 h-[1px] bg-primary/10" />
                ) : null}

                {showSiteReadinessPaymentReminder ? (
                  <View className="flex-row items-center gap-3 p-4">
                    <CircleIcon
                      d={CARD_PATH}
                      bg="rgba(226, 88, 39, 0.12)"
                      stroke={colors.secondary}
                    />
                    <View className="flex-1">
                      <Text className="font-sora-semibold text-[15px] text-primary">
                        Payment Reminder · 30% Site Readiness
                      </Text>
                      <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
                        Your project is ready for Site Readiness. Please complete your 30% payment.
                      </Text>
                    </View>
                  </View>
                ) : null}

                {showSiteReadinessPaymentReminder &&
                (showPaymentReminder || showUsableHandover || showHandover || showServicing || chatUnread > 0) ? (
                  <View className="mx-4 h-[1px] bg-primary/10" />
                ) : null}

                {showPaymentReminder && activeId !== undefined ? (
                  <Pressable
                    onPress={() =>
                      router.navigate({
                        pathname: '/project/client-approval/[leadId]',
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
                      <Text className="font-sora-semibold text-[15px] text-primary">
                        Payment Reminder · 60% Client Approval
                      </Text>
                      <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
                        Your project is in Client Approval. Tap to open.
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                {showPaymentReminder &&
                (showUsableHandover || showHandover || showServicing || chatUnread > 0) ? (
                  <View className="mx-4 h-[1px] bg-primary/10" />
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
                        <Text className="font-sora-semibold text-[15px] text-primary">
                          Share your usable handover feedback
                        </Text>
                        <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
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
                  <View className="mx-4 h-[1px] bg-primary/10" />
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
                        <Text className="font-sora-semibold text-[15px] text-primary">
                          Share your final handover feedback
                        </Text>
                        <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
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
                  <View className="mx-4 h-[1px] bg-primary/10" />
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
                        <Text className="font-sora-semibold text-[15px] text-primary">
                          Share your servicing feedback
                        </Text>
                        <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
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
                  <View className="mx-4 h-[1px] bg-primary/10" />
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
                      <Text className="font-sora-semibold text-[15px] text-primary">
                        New messages in Chats
                      </Text>
                      <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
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

          {hasYesterday ? (
            <View className="mt-5">
              <Text className="mb-2 font-madefor-medium text-[12px] text-primary/60">
                Project Updates
              </Text>
              <View className="overflow-hidden rounded-[20px] border border-primary/10 bg-white">
                {isHandedOver && activeId !== undefined ? (
                  <Pressable
                    onPress={() => router.push(`/project/${activeId}` as never)}
                    className="flex-row items-center gap-3 p-4 active:opacity-80"
                  >
                    <CircleIcon d={CHECK_PATH} bg="#DCFCE7" stroke="#15803D" />
                    <View className="flex-1">
                      <Text className="font-sora-semibold text-[15px] text-primary">
                        Project handed over
                      </Text>
                      <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
                        All {tracker.data?.project.milestones_total ?? 12} milestones completed.
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                {isHandedOver && isPaidFull ? (
                  <View className="mx-4 h-[1px] bg-primary/10" />
                ) : null}

                {isPaidFull ? (
                  <Pressable
                    onPress={() => router.push('/home/payments' as never)}
                    className="flex-row items-center gap-3 p-4 active:opacity-80"
                  >
                    <CircleIcon d={CARD_PATH} bg="#DCFCE7" stroke="#15803D" />
                    <View className="flex-1">
                      <Text className="font-sora-semibold text-[15px] text-primary">
                        Payment complete
                      </Text>
                      <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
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
              <Text className="mb-2 font-madefor-medium text-[12px] text-primary/60">
                Complaints
              </Text>
              <View className="overflow-hidden rounded-[20px] border border-primary/10 bg-white">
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
                    <Text className="font-sora-semibold text-[15px] text-primary">
                      Complaint open
                    </Text>
                    <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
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
