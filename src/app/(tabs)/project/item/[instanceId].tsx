import { router, useLocalSearchParams } from 'expo-router';

import { ScreenTitle, TrackerScreen } from '@/components/project-list';
import { useProjectInstances } from '@/lib/projects-api';

// Tracker for one item of a project that has several.
export default function ProjectItemScreen() {
  const { instanceId, leadId } = useLocalSearchParams<{ instanceId: string; leadId: string }>();
  const lead = Number(leadId);
  const instances = useProjectInstances(Number.isInteger(lead) ? lead : undefined);
  const instance = instances.data?.find((i) => i.id === Number(instanceId));

  return (
    <TrackerScreen
      header={
        <ScreenTitle
          compact
          title={instance?.title ?? 'Item'}
          subtitle={instance?.product_structure.type}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/project'))}
        />
      }
      leadId={Number.isInteger(lead) ? lead : undefined}
      instance={instance}
      query={instances}
    />
  );
}
