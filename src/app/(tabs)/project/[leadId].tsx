import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';

import { ProjectTrackerScreen } from '@/components/project-list';

// Client Project Tracker for one booking.
export default function ProjectTrackerRoute() {
  const { leadId, focus, from } = useLocalSearchParams<{
    leadId: string;
    focus?: string;
    from?: string;
  }>();
  const id = Number(leadId);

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

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (from === 'home') {
          goHome();
        } else {
          goToProjectList();
        }
        return true;
      });
      return () => sub.remove();
    }, [from, goHome, goToProjectList]),
  );

  return (
    <ProjectTrackerScreen
      leadId={Number.isInteger(id) ? id : undefined}
      focus={focus}
      onBack={() => {
        if (from === 'home') {
          goHome();
          return;
        }
        goToProjectList();
      }}
    />
  );
}
