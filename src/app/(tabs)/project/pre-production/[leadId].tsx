import { router, useLocalSearchParams } from 'expo-router';

import { PreProductionDetailsScreen } from '@/components/project-list';

export default function PreProductionDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <PreProductionDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
