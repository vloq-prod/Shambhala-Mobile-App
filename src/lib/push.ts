import { useQueryClient } from '@tanstack/react-query';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, usePathname, useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { apiClient } from '@/lib/apiClient';
import { refreshComplaints } from '@/lib/complaints-api';
import { IS_DEMO } from '@/lib/demo';
import { useAppSelector } from '@/store';

// Push notifications for signed-in clients: new team messages and project
// updates in their chat. The backend sends them directly via Firebase FCM.

const PUSH_PATH = '/furnixcrm-mobile-app/client/chats/push-token';
const CHANNEL_ID = 'chat';

type ChatPushData = {
  type?: string;
  lead_id?: number | string;
  leadId?: number | string;
  complaint_id?: number | string;
};

/** The chat on screen right now: its own messages don't need a banner. */
let activeChatLeadId: number | null = null;
let registeredToken: string | null = null;

/** Read push payload whether delivered by Expo or directly by Android FCM. */
function payloadOf(n: Notifications.Notification): Record<string, unknown> {
  const direct = n.request.content.data;
  if (direct && typeof direct === 'object' && Object.keys(direct).length > 0) {
    return direct as Record<string, unknown>;
  }
  const trigger = n.request.trigger as
    | { remoteMessage?: { data?: Record<string, unknown> } }
    | null
    | undefined;
  return trigger?.remoteMessage?.data ?? {};
}

/** Dismiss any system tray notifications for a chat the user has opened (WhatsApp-style). */
async function dismissChatNotifications(leadId: number) {
  if (!pushAvailable()) return;
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    const matching = presented.filter((n) => {
      const data = payloadOf(n);
      if (data.type || data.lead_id) {
        return leadOf(data) === leadId && !complaintOf(data);
      }
      // Android FCM background notifications can omit `data` in getPresentedNotificationsAsync.
      return Platform.OS === 'android';
    });
    await Promise.allSettled(
      matching.map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
    );
  } catch {
    // Non-fatal: system tray cleanup should never interrupt chat.
  }
}

export function setActiveChat(leadId: number | null) {
  activeChatLeadId = leadId;
  if (leadId !== null) void dismissChatNotifications(leadId);
}

const positive = (v: unknown) => {
  const id = Number(v);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** The chat a push belongs to (complaint updates are posted in the project chat too). */
const leadOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'client_chat' || d.type === 'client_complaint' ? positive(d.lead_id) : null;
};

const complaintOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'client_complaint' ? positive(d.complaint_id) : null;
};

const servicingLeadOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'SERVICING_COMPLETED' ? positive(d.lead_id) : null;
};

const servicingDueLeadOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'SERVICING_DUE' ? positive(d.lead_id) : null;
};

const erdUpdatedLeadOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'ERD_UPDATED' ? positive(d.lead_id) : null;
};

const usableHandoverConfirmLeadOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'USABLE_HANDOVER_CONFIRM' ? positive(d.lead_id ?? d.leadId) : null;
};

const finalHandoverConfirmLeadOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'FINAL_HANDOVER_CONFIRM' ? positive(d.lead_id ?? d.leadId) : null;
};

const dispatchPlanningFormLeadOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'DISPATCH_PLANNING_FORM' ? positive(d.lead_id ?? d.leadId) : null;
};

const designApprovalLeadOf = (data: unknown) => {
  const d = (data ?? {}) as ChatPushData;
  return d.type === 'DESIGN_APPROVAL_REQUESTED' ? positive(d.lead_id ?? d.leadId) : null;
};

const pushAvailable = () => Platform.OS !== 'web' && !IS_DEMO && Device.isDevice;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = notification.request.content.data;
      const lead = leadOf(data);
      // A complaint update always shows: it's about more than the open chat.
      const viewing =
        !complaintOf(data) &&
        lead !== null &&
        lead === activeChatLeadId &&
        AppState.currentState === 'active';
      return {
        shouldShowBanner: !viewing,
        shouldShowList: !viewing,
        shouldPlaySound: !viewing,
        shouldSetBadge: false,
      };
    },
  });
}

/** Asks for permission (once) and sends this phone's push token to the backend. */
export async function registerClientPush() {
  if (!pushAvailable()) return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Project chat',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#E2725B',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return;

    const { data: token } = await Notifications.getDevicePushTokenAsync();
    console.log('[FCM] Device push token:', token);
    if (typeof token !== 'string' || !token || token === registeredToken) return;
    await apiClient.post(PUSH_PATH, { token, platform: Platform.OS });
    registeredToken = token;
  } catch (error) {
    // No push (e.g. a build without Firebase): chats still update when opened.
    console.warn('Push registration failed', error);
  }
}

/** Stops pushes to this phone. Called on sign-out, while the session is still valid. */
export async function unregisterClientPush() {
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  try {
    await apiClient.delete(PUSH_PATH, { data: { token } });
  } catch {
    // Signing out continues; the backend drops dead tokens when Expo reports them.
  }
}

function openFromPush(data: unknown) {
  const servicingLead = servicingLeadOf(data);
  if (servicingLead) {
    router.push({
      pathname: '/project/servicing/[leadId]',
      params: { leadId: String(servicingLead) },
    });
    return;
  }
  const servicingDueLead = servicingDueLeadOf(data);
  if (servicingDueLead) {
    router.push({
      pathname: '/project/[leadId]',
      params: { leadId: String(servicingDueLead), focus: 'servicing' },
    });
    return;
  }
  const erdLead = erdUpdatedLeadOf(data);
  if (erdLead) {
    router.push({
      pathname: '/project/production/[leadId]',
      params: { leadId: String(erdLead) },
    });
    return;
  }
  const usableLead = usableHandoverConfirmLeadOf(data);
  if (usableLead) {
    router.push({
      pathname: '/project/usable-handover/[leadId]',
      params: { leadId: String(usableLead) },
    });
    return;
  }
  const finalLead = finalHandoverConfirmLeadOf(data);
  if (finalLead) {
    router.push({
      pathname: '/project/handover/[leadId]',
      params: { leadId: String(finalLead) },
    });
    return;
  }
  const dispatchPlanningLead = dispatchPlanningFormLeadOf(data);
  if (dispatchPlanningLead) {
    router.push({
      pathname: '/project/dispatch-planning/[leadId]',
      params: { leadId: String(dispatchPlanningLead) },
    });
    return;
  }
  const designApprovalLead = designApprovalLeadOf(data);
  if (designApprovalLead) {
    router.push({
      pathname: '/project/client-approval/[leadId]',
      params: { leadId: String(designApprovalLead) },
    });
    return;
  }
  const complaint = complaintOf(data);
  if (complaint) {
    router.push({ pathname: '/home/complaints/[id]', params: { id: String(complaint) } });
    return;
  }
  const type = (data as ChatPushData | null | undefined)?.type;
  if (type === 'PAYMENT_RECEIVED' || type === 'PAYMENT_REMINDER') {
    router.push('/home/payments' as never);
    return;
  }
  const lead = leadOf(data);
  if (lead) router.push({ pathname: '/chat/[projectId]', params: { projectId: String(lead) } });
}

/**
 * Registers the phone while a client is signed in, refreshes the chat list when a
 * push arrives, and opens the chat when a notification is tapped.
 */
export function useClientPush() {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const rootNavigationState = useRootNavigationState();
  const isClient = useAppSelector(
    (state) =>
      Boolean(state.auth.token) &&
      (state.auth.accountType === 'client' || state.auth.accountType === 'architect'),
  );
  const lastResponse = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (isClient) void registerClientPush();
  }, [isClient]);

  // A tap that opened the app (cold start) or brought it to the foreground.
  // Wait until the router has mounted and left the index/sign-in redirect so
  // the cold-start redirect to Home doesn't overwrite the target screen.
  useEffect(() => {
    if (!isClient || !lastResponse) return;
    if (lastResponse.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    if (!rootNavigationState?.key) return;
    if (pathname === '/' || pathname === '/sign-in') return;
    const data = lastResponse.notification.request.content.data;
    const timer = setTimeout(() => {
      openFromPush(data);
      Notifications.clearLastNotificationResponse();
    }, 150);
    return () => clearTimeout(timer);
  }, [isClient, lastResponse, rootNavigationState?.key, pathname]);

  useEffect(() => {
    if (!pushAvailable()) return;
    const received = Notifications.addNotificationReceivedListener((n) => {
      const data = n.request.content.data;
      if (leadOf(data)) void queryClient.invalidateQueries({ queryKey: ['client-chat-threads'] });
      const complaint = complaintOf(data);
      if (complaint) refreshComplaints(queryClient, complaint);
      const trackerLead =
        servicingLeadOf(data) ??
        servicingDueLeadOf(data) ??
        erdUpdatedLeadOf(data) ??
        usableHandoverConfirmLeadOf(data) ??
        finalHandoverConfirmLeadOf(data) ??
        dispatchPlanningFormLeadOf(data) ??
        designApprovalLeadOf(data);
      if (trackerLead) {
        void queryClient.invalidateQueries({ queryKey: ['client-project-tracker', trackerLead] });
        void queryClient.invalidateQueries({ queryKey: ['project-tracker', trackerLead] });
        void queryClient.invalidateQueries({ queryKey: ['project-updates', trackerLead] });
        void queryClient.invalidateQueries({ queryKey: ['client-dashboard'] });
        void queryClient.invalidateQueries({ queryKey: ['client-chat-threads'] });
      }
    });
    return () => received.remove();
  }, [queryClient]);
}
