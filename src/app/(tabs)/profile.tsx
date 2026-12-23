import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { BrandMark, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { logoutSession } from '@/lib/auth-api';
import { useChatUnreadTotal } from '@/lib/chat-api';
import { isOpen, useComplaintProjects, useComplaints } from '@/lib/complaints';
import { DEMO_CLIENT_NAME, IS_DEMO } from '@/lib/demo';
import { projectTitle, stageLabel, useClientProjects } from '@/lib/projects-api';
import { useTheme } from '@/providers/theme-provider';
import { useAppDispatch, useAppSelector } from '@/store';
import { logout } from '@/store/auth-slice';

// WhatsApp-style profile: big centred photo, name and number, a row of quick
// actions, then grouped info rows. Read-only; details are changed by the team.

const muted = 'rgba(73,54,48,0.55)';
const danger = '#DC2626';

const glyphs = {
  user: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
  mail: 'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm-1 1 9 6 9-6',
  phone:
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z',
  store: 'M3 9 4.5 4h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6',
  wrench:
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  chat: 'M21 12a8 8 0 0 1-11.6 7.14L4 20.5l1.36-4.9A8 8 0 1 1 21 12Z',
  settings:
    'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11',
  ruler: 'M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Zm-14-7.6 2 2m1.5-5.5 2 2m-8.5 8.5 2 2m1.5 5.5 2 2',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 13h8M8 17h5',
  box: 'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16ZM3.3 7l8.7 5 8.7-5M12 22V12',
  truck: 'M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2m9 0H9m5 0a2 2 0 1 0 4 0m-4 0a2 2 0 1 1 4 0m-9 0a2 2 0 1 0 4 0m-4 0a2 2 0 1 1 4 0m5 0h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14',
  checkCircle: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3',
} as const;

function projectStageBadge(stage: string | null, isDark: boolean) {
  switch (stage) {
    case 'final-handover-stage':
    case 'usable-handover-stage':
    case 'project-completed':
    case 'servicing-stage':
      return {
        icon: glyphs.checkCircle,
        color: isDark ? '#4ADE80' : '#16A34A',
        bg: isDark ? 'rgba(34,197,94,0.18)' : 'rgba(22,163,74,0.12)',
      };
    case 'under-installation-stage':
      return {
        icon: glyphs.wrench,
        color: colors.secondary,
        bg: 'rgba(226,88,39,0.14)',
      };
    case 'dispatch-planning-stage':
    case 'dispatch-stage':
    case 'ready-to-dispatch-stage':
      return {
        icon: glyphs.truck,
        color: isDark ? '#38BDF8' : '#0284C7',
        bg: isDark ? 'rgba(56,189,248,0.16)' : 'rgba(2,132,199,0.12)',
      };
    case 'production-stage':
    case 'order-login-stage':
    case 'site-readiness-stage':
      return {
        icon: glyphs.box,
        color: isDark ? '#FBBF24' : '#B45309',
        bg: isDark ? 'rgba(251,191,36,0.16)' : 'rgba(180,83,9,0.12)',
      };
    case 'initial-site-measurement':
    case 'final-site-measurement-stage':
      return {
        icon: glyphs.ruler,
        color: isDark ? '#60A5FA' : '#2563EB',
        bg: isDark ? 'rgba(96,165,250,0.16)' : 'rgba(37,99,235,0.12)',
      };
    case 'designing-stage':
    case 'client-documentation-stage':
    case 'client-approval-stage':
    case 'tech-check-stage':
      return {
        icon: glyphs.doc,
        color: isDark ? '#C084FC' : '#7C3AED',
        bg: isDark ? 'rgba(192,132,252,0.16)' : 'rgba(124,58,237,0.12)',
      };
    default:
      return {
        icon: icons.armchair,
        color: colors.secondary,
        bg: 'rgba(226,88,39,0.12)',
      };
  }
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (parts[0][0] + last).toUpperCase();
}

export default function ProfileScreen() {
  const padding = useTabScreenPadding();
  const { palette } = useTheme();
  const dispatch = useAppDispatch();
  const auth = useAppSelector((state) => state.auth);
  const accountType = auth.accountType;
  const isClient = accountType === 'client' || IS_DEMO;
  const [signingOut, setSigningOut] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const { data: projects = [] } = useClientProjects();
  const { complaints } = useComplaints();
  const chatUnread = useChatUnreadTotal();
  const complaintProjects = useComplaintProjects();
  const complaintsEnabled =
    (isClient || accountType === 'architect') &&
    (complaintProjects.enabled || complaints.length > 0);
  const openComplaints = complaints.filter(isOpen).length;

  const name =
    auth.client?.name || auth.user?.user_name || (IS_DEMO ? DEMO_CLIENT_NAME : 'Your profile');
  const email = auth.client?.email || auth.user?.user_email || null;
  const phone = auth.client
    ? `${auth.client.country_code ? `+${auth.client.country_code.replace(/^\+/, '')} ` : ''}${auth.client.contact_no}`
    : auth.user?.user_contact || null;
  const vendorName =
    projects[0]?.vendor?.vendor_name ||
    auth.leads[0]?.vendor?.vendor_name ||
    auth.user?.vendor?.vendor_name ||
    null;

  function confirmSignOut() {
    setLogoutModalOpen(true);
  }

  async function signOut() {
    setSigningOut(true);
    await logoutSession(accountType);
    setLogoutModalOpen(false);
    // Clearing the token redirects back to sign-in.
    dispatch(logout());
  }

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <ScrollView
        {...tabScrollProps}
        contentContainerStyle={{ ...padding, paddingHorizontal: 16, flexGrow: 1 }}
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          {/* Top right Settings button */}
          <View className="flex-row justify-end pt-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              hitSlop={8}
              onPress={() => router.push('/settings')}
              style={{
                backgroundColor: palette.surface,
                borderWidth: 1,
                borderColor: palette.border,
              }}
              className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
            >
              <Icon d={glyphs.settings} color={palette.primary} size={20} />
            </Pressable>
          </View>

          {/* Photo, name and number */}
          <View className="-mt-4 items-center">
            <View
              accessible={false}
              className="h-[120px] w-[120px] items-center justify-center rounded-full"
              style={{ backgroundColor: 'rgba(226,88,39,0.14)' }}
            >
              <Text
                className="font-sora-semibold text-[42px] tracking-[-1px]"
                style={{ color: colors.secondary }}
              >
                {initialsOf(name)}
              </Text>
            </View>
            <Text
              accessibilityRole="header"
              style={{ color: palette.text }}
              className="mt-4 text-center font-sora-semibold text-[24px] leading-[30px] tracking-[-0.6px]"
            >
              {name}
            </Text>
            {phone ? (
              <Text className="mt-1 font-madefor text-[15px]" style={{ color: palette.textMuted }} selectable>
                {phone}
              </Text>
            ) : null}
          </View>

          {/* Quick actions */}
          <View className="mt-6 flex-row gap-3">
            <ActionTile
              icon={glyphs.chat}
              label="Chat"
              badge={chatUnread > 0 ? chatUnread : undefined}
              onPress={() => router.navigate('/chats')}
            />
            {complaintsEnabled ? (
              <ActionTile
                icon={glyphs.wrench}
                label="Complaints"
                badge={openComplaints > 0 ? openComplaints : undefined}
                onPress={() => router.push('/home/complaints')}
              />
            ) : null}
          </View>

          {/* About-style info rows */}
          <Card>
            <InfoRow icon={glyphs.user} label="Name" value={name} />
            <InfoRow icon={glyphs.mail} label="Email" value={email} />
            <InfoRow
              icon={glyphs.phone}
              label="Phone"
              value={phone}
              last={!vendorName}
            />
            {vendorName ? (
              <InfoRow
                icon={glyphs.store}
                label={isClient ? 'Interior partner' : 'Company'}
                value={vendorName}
                last
              />
            ) : null}
          </Card>
          {isClient ? (
            <Text
              className="mt-2 px-4 font-madefor text-[12px] leading-[17px]"
              style={{ color: palette.textMuted }}
            >
              To change your details, send a message to your project team.
            </Text>
          ) : null}

          {/* Projects, like WhatsApp's "groups in common" */}
          {isClient && projects.length > 0 ? (
            <>
              <Text
                className="mb-2 mt-7 px-4 font-madefor-medium text-[13px]"
                style={{ color: palette.textMuted }}
              >
                {projects.length} {projects.length === 1 ? 'project' : 'projects'}
              </Text>
              <Card flush>
                {projects.map((project, index) => (
                  <ProjectRow
                    key={project.id}
                    title={projectTitle(project)}
                    code={project.lead_code}
                    stage={stageLabel(project.stage)}
                    rawStage={project.stage}
                    last={index === projects.length - 1}
                    onPress={() =>
                      router.navigate({
                        pathname: '/project/[leadId]',
                        params: { leadId: String(project.id) },
                      })
                    }
                  />
                ))}
              </Card>
            </>
          ) : null}

          {/* Red action row, like "Block" / "Log out" */}
          <Card>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Log out"
              accessibilityState={{ disabled: signingOut, busy: signingOut }}
              disabled={signingOut}
              onPress={confirmSignOut}
              className="min-h-[52px] flex-row items-center gap-4 px-4 active:bg-primary/[0.04]"
            >
              {signingOut ? (
                <ActivityIndicator size="small" color={danger} />
              ) : (
                <Icon d={glyphs.logout} color={danger} size={22} />
              )}
              <Text className="font-madefor-medium text-[16px]" style={{ color: danger }}>
                Log out
              </Text>
            </Pressable>
          </Card>

          <BrandMark />
        </View>
      </ScrollView>

      <Modal
        visible={logoutModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!signingOut) setLogoutModalOpen(false);
        }}
        statusBarTranslucent
      >
        <View className="flex-1 items-center justify-center bg-black/55 px-6">
          <View
            accessibilityViewIsModal
            style={{
              backgroundColor: palette.surface,
              borderWidth: 1,
              borderColor: palette.border,
            }}
            className="w-full max-w-[360px] items-center rounded-[28px] p-6"
          >
            <View
              className="h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: 'rgba(220,38,38,0.14)' }}
            >
              <Icon d={glyphs.logout} color={danger} size={24} />
            </View>
            <Text
              accessibilityRole="header"
              style={{ color: palette.text }}
              className="mt-4 text-center font-sora-semibold text-[20px] tracking-[-0.4px]"
            >
              Log out?
            </Text>
            <Text
              style={{ color: palette.textMuted }}
              className="mt-2 text-center font-madefor text-[14px] leading-[20px]"
            >
              You can sign in again any time with your email.
            </Text>

            <View className="mt-6 w-full flex-row gap-2.5">
              <Pressable
                accessibilityRole="button"
                disabled={signingOut}
                onPress={() => setLogoutModalOpen(false)}
                style={{
                  backgroundColor: palette.surfaceMuted,
                  borderWidth: 1,
                  borderColor: palette.border,
                }}
                className="min-h-[48px] flex-1 items-center justify-center rounded-full active:opacity-75"
              >
                <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={signingOut}
                onPress={() => void signOut()}
                style={{ backgroundColor: danger }}
                className="min-h-[48px] flex-1 items-center justify-center rounded-full active:opacity-85"
              >
                {signingOut ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text className="font-sora-semibold text-[14px] text-white">Log out</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Card({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  const { palette } = useTheme();
  return (
    <View
      className={`${flush ? '' : 'mt-6'} overflow-hidden rounded-[20px]`}
      style={{
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
      }}
    >
      {children}
    </View>
  );
}

function ActionTile({
  icon,
  label,
  badge,
  onPress,
}: {
  icon: string;
  label: string;
  badge?: number;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} open` : label}
      onPress={onPress}
      style={{
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
      }}
      className="flex-1 flex-row items-center justify-center gap-2.5 rounded-[18px] px-4 py-3.5 active:opacity-70"
    >
      <View
        className="h-9 w-9 items-center justify-center rounded-full"
        style={{ backgroundColor: 'rgba(226,88,39,0.12)' }}
      >
        <Icon d={icon} color={colors.secondary} size={18} />
        {badge ? (
          <View
            className="absolute -right-1.5 -top-1 h-[18px] min-w-[18px] items-center justify-center rounded-full px-1"
            style={{ backgroundColor: colors.secondary }}
          >
            <Text className="font-madefor-semibold text-[10px] text-white">{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text className="font-madefor-semibold text-[14px]" style={{ color: palette.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

function InfoRow({
  icon,
  label,
  value,
  last = false,
}: {
  icon: string;
  label: string;
  value: string | null;
  last?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value ?? 'Not added'}`}
      className="flex-row items-center pl-4"
    >
      <Icon d={icon} color={palette.textMuted} size={22} />
      <View
        className="ml-4 flex-1 py-3 pr-4"
        style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: palette.border }}
      >
        <Text className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
          {label}
        </Text>
        <Text
          className="mt-0.5 font-madefor text-[16px] leading-[22px]"
          style={{ color: value ? palette.text : palette.textMuted }}
          selectable
        >
          {value ?? 'Not added'}
        </Text>
      </View>
    </View>
  );
}

function ProjectRow({
  title,
  code,
  stage,
  rawStage,
  last,
  onPress,
}: {
  title: string;
  code: string;
  stage: string | null;
  rawStage: string | null;
  last: boolean;
  onPress: () => void;
}) {
  const { palette, isDark } = useTheme();
  const badge = projectStageBadge(rawStage, isDark);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${code}${stage ? `, ${stage}` : ''}. Open project`}
      onPress={onPress}
      className="flex-row items-center pl-4 active:opacity-70"
    >
      <View
        className="h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: badge.bg }}
      >
        <Icon d={badge.icon} color={badge.color} size={22} />
      </View>
      <View
        className="ml-3 flex-1 flex-row items-center py-3 pr-3"
        style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: palette.border }}
      >
        <View className="flex-1">
          <Text
            className="font-madefor-semibold text-[16px]"
            style={{ color: palette.text }}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text
            className="mt-0.5 font-madefor text-[13px]"
            style={{ color: palette.textMuted }}
            numberOfLines={1}
          >
            {stage ? `${stage} · ${code}` : code}
          </Text>
        </View>
        <Icon d={icons.chevronRight} color={palette.textMuted} size={18} />
      </View>
    </Pressable>
  );
}
