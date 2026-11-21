import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { colors } from '@/constants/theme';
import { logoutSession } from '@/lib/auth-api';
import { useAppDispatch, useAppSelector } from '@/store';
import { logout } from '@/store/auth-slice';

// Profile details come later; for now this holds sign-out.
export default function ProfileScreen() {
  const padding = useTabScreenPadding();
  const dispatch = useAppDispatch();
  const accountType = useAppSelector((state) => state.auth.accountType);
  const [signingOut, setSigningOut] = useState(false);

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
        }}
      >
        <View className="mx-auto w-full max-w-[520px]">
          <Text
            accessibilityRole="header"
            className="font-sora-semibold text-[28px] tracking-[-1px] text-primary"
          >
            Profile
            <Text className="text-secondary">.</Text>
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log out"
            accessibilityState={{ disabled: signingOut, busy: signingOut }}
            disabled={signingOut}
            onPress={() => void signOut()}
            className="mt-8 min-h-12 flex-row items-center justify-center gap-2 rounded-full border border-primary/20 px-5 active:opacity-70 disabled:opacity-60"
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
        </View>
      </ScrollView>
    </View>
  );
}
