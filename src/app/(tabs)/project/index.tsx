import { router } from 'expo-router';

import {
  ProjectCard,
  ProjectListScreen,
  ProjectTrackerScreen,
  ScreenTitle,
  SectionLabel,
} from '@/components/project-list';
import { TabPlaceholder } from '@/components/tab-placeholder';
import { useClientProjects } from '@/lib/projects-api';
import { useAppSelector } from '@/store';
import { IS_DEMO } from '@/lib/demo';

export default function ProjectScreen() {
  const isClient = useAppSelector((state) => state.auth.accountType === 'client');
  const projects = useClientProjects();

  // Project details are a client feature; team members get their screens later.
  if (!isClient && !IS_DEMO) return <TabPlaceholder title="Project" />;

  // A single booking opens straight to its tracker.
  if (projects.data?.length === 1) return <ProjectTrackerScreen leadId={projects.data[0].id} />;

  return (
    <ProjectListScreen
      header={
        <>
          <ScreenTitle title="Projects" />
          {projects.data?.length ? <SectionLabel>Your projects</SectionLabel> : null}
        </>
      }
      query={projects}
      data={projects.data}
      keyOf={(project) => String(project.id)}
      renderItem={(project) => (
        <ProjectCard
          project={project}
          onPress={() =>
            router.push({ pathname: '/project/[leadId]', params: { leadId: String(project.id) } })
          }
        />
      )}
      emptyText="No projects yet."
    />
  );
}
