import { create } from 'axios';
import Constants from 'expo-constants';

// Mirrors the web app's apiClient (VLOQ-CRM-FRONTEND/src/lib/apiClient.ts).
const API_URLS = {
  LOCAL: 'http://localhost:7777/api',
  STAGING: 'https://staging-api.furnixcrm.com/api',
  DEMO: 'https://demo-api.furnixcrm.com/api',
  PRODUCTION: 'https://api.furnixcrm.com/api',
} as const;

const environment = (
  process.env.EXPO_PUBLIC_ENVIRONMENT ?? 'LOCAL'
).toUpperCase() as keyof typeof API_URLS;

// On a physical phone `localhost` is the phone itself. Locally the backend runs on the
// same computer as the Expo dev server, so take that computer's address from the
// dev server the app was loaded from; it follows the Mac when its LAN IP changes.
// EXPO_PUBLIC_API_URL still overrides everything.
function localApiUrl() {
  const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
  return devHost ? `http://${devHost}:7777/api` : API_URLS.LOCAL;
}

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() ||
  (environment === 'LOCAL' ? localApiUrl() : API_URLS[environment]) ||
  API_URLS.LOCAL;

export const apiClient = create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    // Marks app requests so the backend can refuse staff whose franchise has no app access.
    'x-furnixcrm-app': '1',
  },
});

/** Called by the auth store whenever the session token changes. */
export function setApiSessionToken(token: string | null) {
  if (token) apiClient.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete apiClient.defaults.headers.common.Authorization;
}

let onSessionExpired: (() => void) | null = null;

/** Backend code when the person's store / franchise no longer has the app. */
export const APP_NOT_AVAILABLE_CODE = 'APP_NOT_AVAILABLE';

// Why the app last signed the person out, shown once on the sign-in screen.
let signOutNotice: string | null = null;

/** Returns (and clears) the reason for the last forced sign-out, if any. */
export function takeSignOutNotice() {
  const notice = signOutNotice;
  signOutNotice = null;
  return notice;
}

/** Lets the store sign the user out without this module importing the store. */
export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

const shouldForceLogout = (message?: string) => {
  if (!message) return false;

  const normalized = message.toLowerCase();
  return (
    normalized.includes('access token missing') ||
    normalized.includes('invalid token') ||
    normalized.includes('session expired') ||
    normalized.includes('session is no longer active') ||
    normalized.includes('unauthorized') ||
    normalized.includes('user is inactive')
  );
};

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const message = error?.response?.data?.message as string | undefined;
    const hasToken = Boolean(apiClient.defaults.headers.common.Authorization);
    const isAuthRequest = String(error?.config?.url ?? '').includes('/auth/');

    // Their franchise lost app access: sign out and explain why on sign-in.
    if (hasToken && status === 403 && error?.response?.data?.code === APP_NOT_AVAILABLE_CODE) {
      signOutNotice = message ?? null;
      onSessionExpired?.();
      return Promise.reject(error);
    }

    if (
      hasToken &&
      !isAuthRequest &&
      (status === 401 || status === 403) &&
      shouldForceLogout(message)
    ) {
      onSessionExpired?.();
    }

    return Promise.reject(error);
  },
);
