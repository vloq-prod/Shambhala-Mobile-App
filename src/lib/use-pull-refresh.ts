import { useCallback, useState } from 'react';

import { colors } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';

/**
 * Provides RefreshControl props that only show the spinner on explicit
 * pull-to-refresh (not background query refetches) and match dark mode.
 */
export function usePullToRefresh(onRefresh: () => unknown) {
  const { palette } = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const trigger = useCallback(() => {
    setRefreshing(true);
    Promise.resolve(onRefresh()).finally(() => setRefreshing(false));
  }, [onRefresh]);

  return {
    refreshing,
    onRefresh: trigger,
    tintColor: colors.secondary,
    colors: [colors.secondary],
    progressBackgroundColor: palette.surface,
  };
}
