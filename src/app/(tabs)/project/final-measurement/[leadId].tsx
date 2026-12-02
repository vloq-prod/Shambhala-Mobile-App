import { router, useLocalSearchParams } from 'expo-router';

import { FinalMeasurementDetailsScreen } from '@/components/project-list';

export default function FinalMeasurementDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <FinalMeasurementDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
