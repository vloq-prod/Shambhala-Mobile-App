// Demo builds (EXPO_PUBLIC_DEMO_MODE=true) skip sign-in and open straight on
// Home with sample data, for showing the design before the CRM is connected.
// Normal builds never set the flag.
export const IS_DEMO = process.env.EXPO_PUBLIC_DEMO_MODE === 'true';

/** Name shown on the demo dashboard. */
export const DEMO_CLIENT_NAME = 'Kaif Ansari';
