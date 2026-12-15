import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { BrandMark } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { logoutSession } from '@/lib/auth-api';
import { useComplaintProjects, useComplaints } from '@/lib/complaints';
import { useAppDispatch, useAppSelector } from '@/store';
import { logout } from '@/store/auth-slice';

// Profile details come later; for now this holds sign-out.
export default function ProfileScreen() {
  const padding = useTabScreenPadding();
  const dispatch = useAppDispatch();
  const accountType = useAppSelector((state) => state.auth.accountType);
  const [signingOut, setSigningOut] = useState(false);
  const { complaints } = useComplaints();
  const complaintProjects = useComplaintProjects();
  const complaintsEnabled =
    (accountType === 'client' || accountType === 'architect') &&
    (complaintProjects.enabled || complaints.length > 0);

  async function signOut() {
    setSigningOut(true);
    await logoutSession(accountType);
    // Clearing the token redirects back to sign-in.
    dispatch(logout());
  }

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <ScrollView
        {...tabScrollProps}
        contentContainerStyle={{
          ...padding,
          paddingHorizontal: 24,
          flexGrow: 1,
        }}
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          <Text
            accessibilityRole="header"
            className="font-sora-semibold text-[28px] tracking-[-1px] text-primary"
          >
            Profile
            <Text className="text-secondary">.</Text>
          </Text>

          {complaintsEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="My complaints"
              onPress={() => router.push('/home/complaints')}
              className="mt-8 min-h-14 flex-row items-center gap-3.5 rounded-[20px] border border-primary/10 bg-white px-4 active:opacity-70"
            >
              <View className="h-10 w-10 items-center justify-center rounded-full bg-secondary/10">
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" accessible={false}>
                  <Path
                    d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"
                    stroke={colors.secondary}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
              <View className="flex-1">
                <Text className="font-sora-semibold text-[15px] text-primary">My Complaints</Text>
                <Text className="mt-0.5 font-madefor text-[12px] text-primary/60">
                  Raise and track complaints
                </Text>
              </View>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
                <Path
                  d="m9 18 6-6-6-6"
                  stroke={colors.primary}
                  strokeOpacity={0.5}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push('/settings')}
            className={`${complaintsEnabled ? 'mt-3' : 'mt-8'} min-h-14 flex-row items-center gap-3.5 rounded-[20px] border border-primary/10 bg-white px-4 active:opacity-70`}
          >
            <View className="h-10 w-10 items-center justify-center rounded-full bg-secondary/10">
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" accessible={false}>
                <Path
                  d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"
                  stroke={colors.secondary}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <View className="flex-1">
              <Text className="font-sora-semibold text-[15px] text-primary">Settings</Text>
              <Text className="mt-0.5 font-madefor text-[12px] text-primary/60">
                Notifications and app info
              </Text>
            </View>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
              <Path
                d="m9 18 6-6-6-6"
                stroke={colors.primary}
                strokeOpacity={0.5}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log out"
            accessibilityState={{ disabled: signingOut, busy: signingOut }}
            disabled={signingOut}
            onPress={() => void signOut()}
            className="mt-3 min-h-12 flex-row items-center justify-center gap-2 rounded-full border border-primary/20 px-5 active:opacity-70 disabled:opacity-60"
          >
            {signingOut ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
                <Path
                  d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"
                  stroke={colors.primary}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            )}
            <Text className="font-madefor-medium text-[14px] text-primary">Log out</Text>
          </Pressable>

          <BrandMark />
        </View>
      </ScrollView>
    </View>
  );
}
