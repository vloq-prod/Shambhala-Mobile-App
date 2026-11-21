import { router, useLocalSearchParams } from 'expo-router';

import { ProjectUpdatesScreen } from '@/components/project-list';

// Published updates for one booking.
export default function ProjectUpdatesRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);

  return (
    <ProjectUpdatesScreen
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace({ pathname: '/project/[leadId]', params: { leadId } })
      }
    />
  );
}
