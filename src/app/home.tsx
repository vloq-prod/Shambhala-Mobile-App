import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/constants/theme';
import { logoutSession } from '@/lib/auth-api';
import { useAppDispatch, useAppSelector } from '@/store';
import { logout } from '@/store/auth-slice';

// Main page shown after sign-in. CRM features will be added here.
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const auth = useAppSelector((state) => state.auth);
  const [signingOut, setSigningOut] = useState(false);

  if (!auth.token) return <Redirect href="/sign-in" />;

  const isClient = auth.accountType === 'client';
  const name = (isClient ? auth.client?.name : auth.user?.user_name) || 'there';
  const email = isClient ? auth.client?.email : auth.user?.user_email;
  const vendorName = isClient ? auth.leads[0]?.vendor?.vendor_name : auth.user?.vendor?.vendor_name;
  const role = isClient ? 'Client' : String(auth.user?.user_type?.user_type ?? 'Team member');

  async function signOut() {
    setSigningOut(true);
    await logoutSession(auth.accountType);
    // Clearing the token redirects back to sign-in.
    dispatch(logout());
  }

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
          paddingHorizontal: 24,
        }}
      >
        <View className="mx-auto w-full max-w-[520px]">
          <View className="flex-row items-center justify-between">
            <Image
              source={require('@/assets/expo.icon/Shambhala-Logo.avif')}
              accessibilityLabel="Shambhala"
              contentFit="contain"
              contentPosition="left"
              style={{ width: 150, height: 43 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Log out"
              accessibilityState={{ disabled: signingOut, busy: signingOut }}
              disabled={signingOut}
              onPress={() => void signOut()}
              className="min-h-11 flex-row items-center gap-2 rounded-full border border-white/20 px-4 active:opacity-70 disabled:opacity-60"
            >
              {signingOut ? (
                <ActivityIndicator size="small" color={colors.foreground} />
              ) : (
                <HomeIcon name="logout" color={colors.foreground} />
              )}
              <Text className="font-madefor-medium text-[13px] text-foreground">Log out</Text>
            </Pressable>
          </View>

          <Text className="mt-10 font-madefor text-[15px] text-white/70">Welcome back,</Text>
          <Text
            accessibilityRole="header"
            className="mt-1 font-sora-semibold text-[30px] leading-[38px] tracking-[-1px] text-foreground"
          >
            {name}
            <Text className="text-secondary">.</Text>
          </Text>

          <View className="mt-8 rounded-[24px] bg-white p-5">
            <View className="flex-row items-center gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-full bg-secondary/15">
                <HomeIcon name={isClient ? 'user' : 'briefcase'} color={colors.secondary} />
              </View>
              <View className="flex-1">
                <Text className="font-sora-semibold text-[16px] text-primary">{role}</Text>
                {vendorName ? (
                  <Text className="mt-0.5 font-madefor text-[13px] text-primary/70">
                    {vendorName}
                  </Text>
                ) : null}
              </View>
            </View>
            {email ? (
              <View className="mt-4 flex-row items-center gap-2 border-t border-primary/10 pt-4">
                <HomeIcon name="mail" color={colors.primary} size={16} />
                <Text numberOfLines={1} className="flex-1 font-madefor text-[14px] text-primary">
                  {email}
                </Text>
              </View>
            ) : null}
          </View>

          {isClient && auth.leads.length > 0 && (
            <View className="mt-8">
              <Text className="mb-3 font-sora-semibold text-[17px] text-foreground">
                Your projects
              </Text>
              <View className="gap-3">
                {auth.leads.map((lead) => (
                  <View
                    key={lead.id}
                    className="rounded-[20px] border border-white/15 bg-white/5 p-4"
                  >
                    <Text className="font-madefor-medium text-[12px] uppercase tracking-[1px] text-secondary">
                      {lead.lead_code}
                    </Text>
                    <Text className="mt-1 font-sora-semibold text-[15px] text-foreground">
                      {`${lead.firstname} ${lead.lastname}`.trim()}
                    </Text>
                    {lead.site_address ? (
                      <Text className="mt-1 font-madefor text-[13px] leading-5 text-white/70">
                        {lead.site_address}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const iconPaths = {
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11',
  mail: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 2 9 6 9-6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  briefcase:
    'M4 8h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Zm5 0V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
} as const;

function HomeIcon({
  name,
  color,
  size = 18,
}: {
  name: keyof typeof iconPaths;
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d={iconPaths[name]}
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
