import { router, useLocalSearchParams } from 'expo-router';

import { HandoverDetailsScreen } from '@/components/project-list';

export default function HandoverDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <HandoverDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
