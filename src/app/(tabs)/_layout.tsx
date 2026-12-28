import { requireOptionalNativeModule } from 'expo-modules-core';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { NativeTabs } from 'expo-router/native-tabs';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { FloatingTabBar, TabIcon } from '@/components/floating-tab-bar';
import { colors } from '@/constants/theme';
import { useChatUnreadTotal } from '@/lib/chat-api';
import { chatUnreadTotal } from '@/lib/chat-mock';
import { IS_DEMO } from '@/lib/demo';
import { useStaffTheme } from '@/lib/staff-theme';
import { useTheme } from '@/providers/theme-provider';
import { useAppSelector } from '@/store';

const NavigationBarComponent =
  Platform.OS === 'android' && requireOptionalNativeModule('ExpoNavigationBar')
    ? (require('expo-navigation-bar') as typeof import('expo-navigation-bar')).NavigationBar
    : null;

/** Unread chat messages for the Chats tab badge (sample count in the demo build). */
function useChatBadge() {
  const live = useChatUnreadTotal();
  return IS_DEMO ? chatUnreadTotal() : live;
}

// Signed-in area. iOS gets the system tab bar (Liquid Glass on iOS 26+);
// Android gets the floating pill bar.
export default function TabsLayout() {
  const signedIn = useAppSelector((state) => Boolean(state.auth.token));
  const { isDark, palette } = useTheme();

  useEffect(() => {
    if (Platform.OS === 'android') {
      void SystemUI.setBackgroundColorAsync(palette.background);
    }
  }, [palette.background]);

  if (!signedIn && !IS_DEMO) return <Redirect href="/sign-in" />;

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {NavigationBarComponent ? <NavigationBarComponent style={isDark ? 'light' : 'dark'} /> : null}
      {Platform.OS === 'ios' ? <IosTabs /> : <AndroidTabs />}
    </>
  );
}

function IosTabs() {
  const chatUnread = useChatBadge();
  const isStaff = useAppSelector((state) => state.auth.accountType === 'system_user');
  const staff = useStaffTheme();
  return (
    <NativeTabs tintColor={isStaff && !IS_DEMO ? staff.brand : colors.secondary}>
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="project">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'square.stack.3d.up', selected: 'square.stack.3d.up.fill' }}
        />
        <NativeTabs.Trigger.Label>
          {isStaff && !IS_DEMO ? 'Modules' : 'Project'}
        </NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="chats">
        <NativeTabs.Trigger.Icon
          sf={{
            default: 'bubble.left.and.bubble.right',
            selected: 'bubble.left.and.bubble.right.fill',
          }}
        />
        <NativeTabs.Trigger.Label>Chats</NativeTabs.Trigger.Label>
        {chatUnread > 0 ? (
          <NativeTabs.Trigger.Badge>{String(chatUnread)}</NativeTabs.Trigger.Badge>
        ) : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function AndroidTabs() {
  const chatUnread = useChatBadge();
  const { palette } = useTheme();
  const isStaff = useAppSelector((state) => state.auth.accountType === 'system_user');
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'shift',
        sceneStyle: { backgroundColor: palette.background },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <TabIcon name="home" color={color} />,
        }}
      />
      <Tabs.Screen
        name="project"
        options={{
          title: isStaff && !IS_DEMO ? 'Modules' : 'Project',
          tabBarIcon: ({ color }) => <TabIcon name="project" color={color} />,
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: 'Chats',
          tabBarIcon: ({ color }) => <TabIcon name="chats" color={color} />,
          tabBarBadge: chatUnread || undefined,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }) => <TabIcon name="profile" color={color} />,
        }}
      />
    </Tabs>
  );
}
