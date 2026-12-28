import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';
import { useTheme } from '@/providers/theme-provider';
import { useAppSelector } from '@/store';

// Staff (CRM user) screens use the web CRM's look, not the client theme:
// the web's neutral shades, with the vendor's DB theme as the brand colour.
// Same rule as the web's useVendorBrandStyle (complaints module): use the
// vendor's sidebar_bg / sidebar_text when both exist, otherwise the default.

interface ThemeMapping {
  key: string;
  light: string;
  dark: string;
}

interface VendorTheme {
  id: number;
  vendor_id: number;
  name: string;
  mappings: ThemeMapping[];
}

/** EXPO_PUBLIC_USE_DB_THEME=true turns the vendor DB theme on; default is plain black. */
export const USE_DB_THEME = process.env.EXPO_PUBLIC_USE_DB_THEME === 'true';

export function useVendorTheme(vendorId: number | undefined) {
  return useQuery({
    queryKey: ['vendor-theme', vendorId],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: VendorTheme | null }>(
        `/themes/vendorId/${vendorId}/active`,
      );
      return data?.data ?? null;
    },
    enabled: USE_DB_THEME && !!vendorId,
    staleTime: 30 * 60 * 1000,
  });
}

// The web's shadcn neutral tokens (globals.css), converted to hex.
const lightNeutral = {
  background: '#F2F2F2',
  surface: '#FFFFFF',
  muted: '#F4F4F5',
  text: '#0A0A0A',
  textMuted: '#8A8A8A',
  border: '#ECECEC',
  primary: '#0A0A0A',
  primaryText: '#FFFFFF',
};

const darkNeutral = {
  background: '#0A0A0A',
  surface: '#171717',
  muted: '#262626',
  text: '#FAFAFA',
  textMuted: '#A1A1A1',
  border: 'rgba(255,255,255,0.10)',
  primary: '#FAFAFA',
  primaryText: '#0A0A0A',
};

// Accent colours the web dashboard uses for its cards and charts.
export const staffAccents = {
  emerald: '#10B981',
  sky: '#0EA5E9',
  violet: '#8B5CF6',
  amber: '#F59E0B',
  rose: '#F43F5E',
  orange: '#F97316',
} as const;

export type StaffTheme = typeof lightNeutral & {
  isDark: boolean;
  /** Vendor brand colour (DB theme), or the neutral primary. */
  brand: string;
  /** Text shown on top of `brand`. */
  brandText: string;
  hasVendorTheme: boolean;
};

export function useStaffTheme(): StaffTheme {
  const { isDark } = useTheme();
  const vendorId = useAppSelector((state) => state.auth.user?.vendor_id);
  const { data: vendorTheme } = useVendorTheme(vendorId);

  const pick = (key: string) => {
    const mapping = vendorTheme?.mappings.find((m) => m.key === key);
    return mapping ? (isDark ? mapping.dark : mapping.light) : undefined;
  };
  const bg = pick('sidebar_bg');
  const text = pick('sidebar_text');
  // Both or neither: one alone could be unreadable on the default other.
  const hasVendorTheme = USE_DB_THEME && Boolean(bg && text);
  const base = isDark ? darkNeutral : lightNeutral;

  return {
    ...base,
    isDark,
    brand: hasVendorTheme ? bg! : base.primary,
    brandText: hasVendorTheme ? text! : base.primaryText,
    hasVendorTheme,
  };
}

/** Adds an alpha channel to a #RRGGBB colour. */
export function withAlpha(hex: string, alpha: number) {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${clean}${a}`;
}
