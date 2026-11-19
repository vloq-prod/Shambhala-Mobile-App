import { router } from 'expo-router';

import {
  ProjectCard,
  ProjectItems,
  ProjectListScreen,
  ScreenTitle,
  SectionLabel,
} from '@/components/project-list';
import { TabPlaceholder } from '@/components/tab-placeholder';
import { useClientProjects } from '@/lib/projects-api';
import { useAppSelector } from '@/store';

export default function ProjectScreen() {
  const isClient = useAppSelector((state) => state.auth.accountType === 'client');
  const projects = useClientProjects();

  // Project details are a client feature; team members get their screens later.
  if (!isClient) return <TabPlaceholder title="Project" />;

  // A single project opens straight to its items (or its tracker, for a single item).
  if (projects.data?.length === 1) return <SingleProject />;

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

function SingleProject() {
  const project = useClientProjects().data?.[0];
  return <ProjectItems project={project} leadId={project?.id} />;
}
