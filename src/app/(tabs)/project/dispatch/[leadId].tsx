import { router, useLocalSearchParams } from 'expo-router';

import { DispatchDetailsScreen } from '@/components/project-list';

export default function DispatchDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <DispatchDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
