import { router, useLocalSearchParams } from 'expo-router';

import { ProjectItems } from '@/components/project-list';
import { useClientProjects } from '@/lib/projects-api';

export default function ProjectInstancesScreen() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const id = Number(leadId);
  const project = useClientProjects().data?.find((p) => p.id === id);

  return (
    <ProjectItems
      project={project}
      leadId={Number.isInteger(id) ? id : undefined}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/project'))}
    />
  );
}
