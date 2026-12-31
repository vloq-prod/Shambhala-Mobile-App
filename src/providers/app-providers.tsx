import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import NetInfo from '@react-native-community/netinfo';
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { type PropsWithChildren, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider as ReduxProvider } from 'react-redux';
import { preventScreenCaptureAsync } from 'expo-screen-capture';

import { useClientPush } from '@/lib/push';
import { ThemeProvider } from '@/providers/theme-provider';
import { loadSession, store } from '@/store';

/** Screenshots and screen recording are blocked unless this is 'true'. */
const ALLOW_SCREEN_CAPTURE = process.env.EXPO_PUBLIC_ALLOW_SCREEN_CAPTURE === 'true';

export function AppProviders({ children }: PropsWithChildren) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, retry: 1 },
          mutations: { retry: 0 },
        },
      }),
  );

  useEffect(() => {
    void loadSession();
  }, []);

  // No screenshots or screen recordings anywhere in the app (project details,
  // payments and chats are private). Android also blanks the app in Recents.
  // EXPO_PUBLIC_ALLOW_SCREEN_CAPTURE=true lifts this for a build (e.g. demos).
  useEffect(() => {
    if (Platform.OS === 'web' || ALLOW_SCREEN_CAPTURE) return;
    preventScreenCaptureAsync('app').catch(() => {});
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const unsubscribe = NetInfo.addEventListener((state) => {
      onlineManager.setOnline(state.isConnected !== false && state.isInternetReachable !== false);
    });
    focusManager.setFocused(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) => {
      focusManager.setFocused(state === 'active');
    });

    return () => {
      unsubscribe();
      subscription.remove();
      focusManager.setFocused(undefined);
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider>
        <KeyboardProvider statusBarTranslucent navigationBarTranslucent preserveEdgeToEdge>
          <SafeAreaProvider>
            <ReduxProvider store={store}>
              <QueryClientProvider client={queryClient}>
                <BottomSheetModalProvider>
                  <PushNotifications />
                  {children}
                </BottomSheetModalProvider>
              </QueryClientProvider>
            </ReduxProvider>
          </SafeAreaProvider>
        </KeyboardProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

/** Needs the store and query client, so it sits inside both providers. */
function PushNotifications() {
  useClientPush();
  return null;
}

const styles = StyleSheet.create({ root: { flex: 1 } });
