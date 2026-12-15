import AsyncStorage from '@react-native-async-storage/async-storage';
import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';

import { setApiSessionToken, setSessionExpiredHandler } from '@/lib/apiClient';
import authReducer, {
  type AuthState,
  logout,
  restoreSession,
  setArchitectCredentials,
  setClientCredentials,
  setCredentials,
} from '@/store/auth-slice';
import customPrivilegesReducer, { setCustomPrivileges } from '@/store/custom-privileges-slice';

const TOKEN_KEY = 'furnixcrm.access-token';
const SESSION_KEY = 'furnixcrm.session';

// The token lives in the device keychain; the rest of the session is not secret.
const tokenStorage = {
  get: () => (Platform.OS === 'web' ? null : SecureStore.getItemAsync(TOKEN_KEY)),
  set: (token: string) =>
    Platform.OS === 'web' ? undefined : SecureStore.setItemAsync(TOKEN_KEY, token),
  clear: () => (Platform.OS === 'web' ? undefined : SecureStore.deleteItemAsync(TOKEN_KEY)),
};

const persistence = createListenerMiddleware();

persistence.startListening({
  matcher: isAnyOf(
    setCredentials,
    setClientCredentials,
    setArchitectCredentials,
    setCustomPrivileges,
    logout,
  ),
  effect: async (_action, api) => {
    const { auth, customPrivileges } = api.getState() as RootState;
    setApiSessionToken(auth.token);
    try {
      if (auth.token) {
        const { token, ...session } = auth;
        await tokenStorage.set(token);
        await AsyncStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ auth: session, customPrivileges: customPrivileges.codes }),
        );
      } else {
        await Promise.all([tokenStorage.clear(), AsyncStorage.removeItem(SESSION_KEY)]);
      }
    } catch (error) {
      console.warn('Failed to persist the FurnixCRM session', error);
    }
  },
});

export const store = configureStore({
  reducer: {
    auth: authReducer,
    customPrivileges: customPrivilegesReducer,
  },
  middleware: (getDefault) => getDefault().prepend(persistence.middleware),
});

// Same forced-logout behaviour as the web apiClient when the backend rejects the session.
setSessionExpiredHandler(() => store.dispatch(logout()));

/** Restores a previously saved session into the store (the web app's `loadSession`). */
export async function loadSession() {
  try {
    const [token, saved] = await Promise.all([
      tokenStorage.get(),
      AsyncStorage.getItem(SESSION_KEY),
    ]);
    if (!token || !saved) return;
    const { auth, customPrivileges } = JSON.parse(saved) as {
      auth: Omit<AuthState, 'token'>;
      customPrivileges: string[];
    };
    setApiSessionToken(token);
    store.dispatch(restoreSession({ ...auth, token }));
    store.dispatch(setCustomPrivileges(customPrivileges));
  } catch (error) {
    console.warn('Failed to restore the FurnixCRM session', error);
  }
}

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
