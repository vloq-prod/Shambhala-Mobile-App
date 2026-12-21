import { useLocalSearchParams, useRouter } from 'expo-router';

import { ReadyToDispatchDetailsScreen } from '@/components/project-list';

export default function ReadyToDispatchDetailsRoute() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  const router = useRouter();
  return (
    <ReadyToDispatchDetailsScreen
      leadId={leadId ? Number(leadId) : undefined}
      onBack={() => router.back()}
    />
  );
}
