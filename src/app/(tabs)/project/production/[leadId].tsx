import { router, useLocalSearchParams } from 'expo-router';

import { ProductionDetailsScreen } from '@/components/project-list';

export default function ProductionDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <ProductionDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
