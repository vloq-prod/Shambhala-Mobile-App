import { isAxiosError } from 'axios';
import { Platform } from 'react-native';

import { apiClient } from '@/lib/apiClient';
import { unregisterClientPush } from '@/lib/push';
import type { AccountType, Architect, Client, ClientLead, User } from '@/store/auth-slice';

// Endpoints served by the backend's furnixcrm-mobile-app module.
const AUTH_PATH = '/furnixcrm-mobile-app/auth';

export async function identifyAccount(email: string) {
  const { data } = await apiClient.post<{ email: string; account_types: AccountType[] }>(
    `${AUTH_PATH}/identify`,
    { email },
  );
  return data;
}

export async function loginSystemUser(email: string, password: string) {
  const { data } = await apiClient.post<{
    token: string;
    user: User;
    customPrivileges: string[];
  }>(`${AUTH_PATH}/login`, {
    email,
    password,
    device_name: 'FurnixCRM Mobile',
    platform: Platform.OS,
  });
  return data;
}

export async function sendClientOtp(email: string) {
  const { data } = await apiClient.post<{
    expires_in_seconds: number;
    resend_after_seconds: number;
  }>(`${AUTH_PATH}/client/send-otp`, { email });
  return data;
}

export async function verifyClientOtp(email: string, otp: string) {
  const { data } = await apiClient.post<{ token: string; client: Client; leads: ClientLead[] }>(
    `${AUTH_PATH}/client/verify-otp`,
    { email, otp },
  );
  return data;
}

export async function sendArchitectOtp(email: string) {
  const { data } = await apiClient.post<{
    expires_in_seconds: number;
    resend_after_seconds: number;
  }>(`${AUTH_PATH}/architect/send-otp`, { email });
  return data;
}

export async function verifyArchitectOtp(email: string, otp: string) {
  const { data } = await apiClient.post<{
    token: string;
    architect: Architect;
    leads: ClientLead[];
  }>(`${AUTH_PATH}/architect/verify-otp`, { email, otp });
  return data;
}

/**
 * Ends a system user's session on the server (the same `/auth/logout` the web uses).
 * Client tokens have no server session; for them only the push token is removed.
 */
export async function logoutSession(accountType: AccountType | null) {
  // Stop chat pushes to this phone while the session can still authorise it.
  if (accountType === 'client' || accountType === 'architect') await unregisterClientPush();
  if (accountType !== 'system_user') return;
  try {
    await apiClient.post('/auth/logout');
  } catch {
    // Sign out locally even if the server can't be reached.
  }
}

/** The backend's message for expected 4xx errors, or a generic fallback. */
export function authErrorMessage(error: unknown) {
  if (isAxiosError<{ message?: string }>(error)) {
    const status = error.response?.status ?? 0;
    const message = error.response?.data?.message;
    if (status >= 400 && status < 500 && message) return message;
  }
  return 'Unable to sign in right now. Please try again.';
}

/** Seconds the backend asked us to wait before resending, if it was a cooldown error. */
export function resendCooldownFrom(error: unknown) {
  if (isAxiosError<{ resend_after_seconds?: number }>(error) && error.response?.status === 429) {
    return error.response.data?.resend_after_seconds ?? null;
  }
  return null;
}
