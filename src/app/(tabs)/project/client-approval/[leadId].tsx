import { router, useLocalSearchParams } from 'expo-router';

import { ClientApprovalDetailsScreen } from '@/components/project-list';

export default function ClientApprovalDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <ClientApprovalDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
