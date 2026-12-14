import { router, useLocalSearchParams } from 'expo-router';

import { ProjectTrackerScreen } from '@/components/project-list';

// Client Project Tracker for one booking.
export default function ProjectTrackerRoute() {
  const { leadId, focus } = useLocalSearchParams<{ leadId: string; focus?: string }>();
  const id = Number(leadId);

  return (
    <ProjectTrackerScreen
      leadId={Number.isInteger(id) ? id : undefined}
      focus={focus}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/project'))}
    />
  );
}
