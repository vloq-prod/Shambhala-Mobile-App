import { Redirect, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { type LeadListParams, StaffLeadListScreen } from '@/components/staff-lead-list';
import type { Hue } from '@/components/staff-modules';
import type { LeadSource } from '@/lib/staff-leads-api';
import { useAppSelector } from '@/store';

// Leads for one Modules menu item (system users only).
export default function ModuleLeadsScreen() {
  const auth = useAppSelector((state) => state.auth);
  const raw = useLocalSearchParams<{
    title?: string;
    group?: string;
    hue?: string;
    glyph?: string;
    source?: string;
    franchiseId?: string;
    franchiseName?: string;
  }>();

  const params = useMemo<LeadListParams | null>(() => {
    try {
      const source = JSON.parse(raw.source ?? '') as LeadSource;
      return {
        title: raw.title ?? 'Leads',
        group: raw.group || undefined,
        hue: (raw.hue as Hue) ?? 'blue',
        glyph: raw.glyph ?? '',
        source,
        franchiseId: raw.franchiseId ? Number(raw.franchiseId) : undefined,
        franchiseName: raw.franchiseName || undefined,
      };
    } catch {
      return null;
    }
  }, [raw.title, raw.group, raw.hue, raw.glyph, raw.source, raw.franchiseId, raw.franchiseName]);

  if (auth.accountType !== 'system_user' || !auth.user || !params)
    return <Redirect href="/project" />;
  return <StaffLeadListScreen user={auth.user} params={params} />;
}
