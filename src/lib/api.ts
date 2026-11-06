import { create } from 'axios';

// Public configuration only. Authentication will be connected with the CRM login flow.
const baseURL = process.env.EXPO_PUBLIC_API_URL?.trim();

export const api = create({
  baseURL,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use((config) => {
  if (!baseURL) {
    throw new Error('Set EXPO_PUBLIC_API_URL in .env.local before making CRM API requests.');
  }
  return config;
});
