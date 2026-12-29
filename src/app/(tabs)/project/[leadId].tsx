import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';

import { ProjectTrackerScreen } from '@/components/project-list';
import { primaryClientProjects, useClientProjects } from '@/lib/projects-api';

// Client Project Tracker for one booking.
export default function ProjectTrackerRoute() {
  const { leadId, focus, from } = useLocalSearchParams<{
    leadId: string;
    focus?: string;
    from?: string;
  }>();
  const id = Number(leadId);
  const projects = useClientProjects();
  const hasMultipleProjects = primaryClientProjects(projects.data).length > 1;

  const goHome = useCallback(() => {
    if (router.canDismiss()) {
      router.dismissAll();
    } else {
      router.replace('/project');
    }
    router.navigate('/home');
  }, []);

  const goToProjectList = useCallback(() => {
    if (router.canDismiss()) {
      router.dismissAll();
    } else {
      router.replace('/project');
    }
  }, []);

  const handleBack = useCallback(() => {
    if (from === 'home') {
      goHome();
      return;
    }
    if (hasMultipleProjects) {
      goToProjectList();
      return;
    }
    goHome();
  }, [from, hasMultipleProjects, goHome, goToProjectList]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        handleBack();
        return true;
      });
      return () => sub.remove();
    }, [handleBack]),
  );

  return (
    <ProjectTrackerScreen
      leadId={Number.isInteger(id) ? id : undefined}
      focus={focus}
      onBack={handleBack}
    />
  );
}
