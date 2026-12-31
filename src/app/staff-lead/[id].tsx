import { Redirect, useLocalSearchParams } from 'expo-router';

import { StaffLeadDetailsScreen } from '@/components/staff-lead/screen';
import { useAppSelector } from '@/store';

// Full lead details for system users (opened from a lead's preview sheet).
export default function StaffLeadScreen() {
  const auth = useAppSelector((state) => state.auth);
  const { id, name, code } = useLocalSearchParams<{ id: string; name?: string; code?: string }>();
  const leadId = Number(id);

  if (auth.accountType !== 'system_user' || !auth.user || !(leadId > 0))
    return <Redirect href="/" />;
  return (
    <StaffLeadDetailsScreen
      user={auth.user}
      leadId={leadId}
      fallbackName={name || undefined}
      fallbackCode={code || undefined}
    />
  );
}
