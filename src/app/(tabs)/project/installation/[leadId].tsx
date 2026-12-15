import { router, useLocalSearchParams } from 'expo-router';

import { InstallationDetailsScreen } from '@/components/project-list';

export default function InstallationDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <InstallationDetailsScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
