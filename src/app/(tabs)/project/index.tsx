import { router } from 'expo-router';

import {
  ProjectCard,
  ProjectListScreen,
  ProjectTrackerScreen,
  ScreenTitle,
  SectionLabel,
} from '@/components/project-list';
import { StaffModulesScreen } from '@/components/staff-modules';
import { TabPlaceholder } from '@/components/tab-placeholder';
import { primaryClientProjects, useClientProjects } from '@/lib/projects-api';
import { useAppSelector } from '@/store';
import { IS_DEMO } from '@/lib/demo';

export default function ProjectScreen() {
  const accountType = useAppSelector((state) => state.auth.accountType);
  const isClient = accountType === 'client';
  const isArchitect = accountType === 'architect';
  const user = useAppSelector((state) => state.auth.user);
  const projects = useClientProjects();
  const visibleProjects = primaryClientProjects(projects.data);

  // Team members get the web CRM's module menu.
  if (accountType === 'system_user' && user && !IS_DEMO) return <StaffModulesScreen user={user} />;

  // Project details are for clients and architects; team members get their screens later.
  if (!isClient && !isArchitect && !IS_DEMO) return <TabPlaceholder title="Project" />;

  // A single booking opens straight to its tracker for clients.
  if (isClient && visibleProjects.length === 1)
    return <ProjectTrackerScreen leadId={visibleProjects[0].id} />;

  return (
    <ProjectListScreen
      header={
        <>
          <ScreenTitle title={isArchitect ? 'Leads' : 'Projects'} />
          {visibleProjects.length ? (
            <SectionLabel>{isArchitect ? 'Assigned leads' : 'Your projects'}</SectionLabel>
          ) : null}
        </>
      }
      query={projects}
      data={visibleProjects}
      keyOf={(project) => String(project.id)}
      renderItem={(project) => (
        <ProjectCard
          project={project}
          onPress={() =>
            router.push({ pathname: '/project/[leadId]', params: { leadId: String(project.id) } })
          }
        />
      )}
      emptyText={isArchitect ? 'No leads assigned yet.' : 'No projects yet.'}
    />
  );
}
