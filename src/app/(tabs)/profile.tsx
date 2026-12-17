import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { BrandMark, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { logoutSession } from '@/lib/auth-api';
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
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  store: 'M3 9 4.5 4h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6',
  wrench:
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  chat: 'M21 12a8 8 0 0 1-11.6 7.14L4 20.5l1.36-4.9A8 8 0 1 1 21 12Z',
  settings:
    'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11',
} as const;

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

  const { data: projects = [] } = useClientProjects();
  const { complaints } = useComplaints();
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
  const addresses = Array.from(
    new Set(
      (projects.length
        ? projects.map((p) => p.site_address)
        : auth.leads.map((l) => l.site_address)
      )
        .map((a) => a?.trim())
        .filter((a): a is string => Boolean(a)),
    ),
  );

  function confirmSignOut() {
    Alert.alert('Log out?', 'You can sign in again any time with your email.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  async function signOut() {
    setSigningOut(true);
    await logoutSession(accountType);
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
          {/* Photo, name and number */}
          <View className="items-center pt-2">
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
          <View className="mt-6 flex-row gap-2.5">
            {isClient ? (
              <ActionTile
                icon={glyphs.chat}
                label="Chat"
                onPress={() => router.navigate('/chats')}
              />
            ) : null}
            {complaintsEnabled ? (
              <ActionTile
                icon={glyphs.wrench}
                label="Complaints"
                badge={openComplaints > 0 ? openComplaints : undefined}
                onPress={() => router.push('/home/complaints')}
              />
            ) : null}
            <ActionTile
              icon={glyphs.settings}
              label="Settings"
              onPress={() => router.push('/settings')}
            />
          </View>

          {/* About-style info rows */}
          <Card>
            <InfoRow icon={glyphs.user} label="Name" value={name} />
            <InfoRow icon={glyphs.mail} label="Email" value={email} />
            <InfoRow
              icon={glyphs.phone}
              label="Phone"
              value={phone}
              last={!isClient && !vendorName}
            />
            {isClient ? (
              <InfoRow
                icon={glyphs.pin}
                label={addresses.length > 1 ? 'Site addresses' : 'Site address'}
                value={addresses.length ? addresses.join('\n') : null}
                last={!vendorName}
              />
            ) : null}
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
    </View>
  );
}

function Card({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  const { palette } = useTheme();
  return (
    <View
      className={`${flush ? '' : 'mt-6'} overflow-hidden rounded-[14px]`}
      style={{ backgroundColor: palette.surface }}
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
      style={{ backgroundColor: palette.surface }}
      className="flex-1 items-center rounded-[14px] py-3 active:opacity-60"
    >
      <View>
        <Icon d={icon} color={colors.secondary} size={24} />
        {badge ? (
          <View
            className="absolute -right-2.5 -top-1.5 h-[18px] min-w-[18px] items-center justify-center rounded-full px-1"
            style={{ backgroundColor: colors.secondary }}
          >
            <Text className="font-madefor-semibold text-[10px] text-white">{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text className="mt-1.5 font-madefor-medium text-[13px]" style={{ color: colors.secondary }}>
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
  last,
  onPress,
}: {
  title: string;
  code: string;
  stage: string | null;
  last: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${code}${stage ? `, ${stage}` : ''}. Open project`}
      onPress={onPress}
      className="flex-row items-center pl-4 active:opacity-70"
    >
      <View
        className="h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: 'rgba(226,88,39,0.12)' }}
      >
        <Icon d={icons.armchair} color={colors.secondary} size={22} />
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
