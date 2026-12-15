import { router, useLocalSearchParams } from 'expo-router';

import { SiteReadinessDetailsScreen } from '@/components/project-list';

export default function SiteReadinessDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <SiteReadinessDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
