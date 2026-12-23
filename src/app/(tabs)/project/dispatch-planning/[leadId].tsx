import { router, useLocalSearchParams } from 'expo-router';

import { DispatchPlanningDetailsScreen } from '@/components/project-list';

export default function DispatchPlanningDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <DispatchPlanningDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
