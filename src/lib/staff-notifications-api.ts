import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';

// CRM notifications for system users: the same endpoints as the web
// Notifications page (VLOQ-CRM-FRONTEND/src/api/notifications.ts).

export type NotificationType =
  | 'LEAD_ASSIGNED'
  | 'TASK_ASSIGNED'
  | 'CHAT_MENTION'
  | 'LEAD_MILESTONE'
  | 'LEAD_ACTION'
  | 'APPROVAL';

export interface StaffNotification {
  id: number;
  title: string;
  message: string;
  type?: NotificationType | null;
  created_at: string;
  is_read: boolean;
  redirect_url?: string | null;
  sender?: { user_name?: string | null } | null;
}

/** Web tab ids, sent as `tab` (omitted for "all"). */
export type NotificationTab = 'all' | 'leads' | 'task' | 'mention' | 'approval';

interface Page {
  items: StaffNotification[];
  unreadCount: number;
  totalCount: number;
  skip: number;
}

const PAGE_SIZE = 20;

async function fetchPage(
  vendorId: number,
  userId: number,
  opts: { tab: NotificationTab; search: string; skip: number; take?: number },
): Promise<Page> {
  const { data } = await apiClient.get(`/notifications/vendor/${vendorId}/user/${userId}`, {
    params: {
      take: opts.take ?? PAGE_SIZE,
      skip: opts.skip,
      ...(opts.tab !== 'all' ? { tab: opts.tab } : {}),
      ...(opts.search ? { search: opts.search } : {}),
    },
  });
  const items: StaffNotification[] = Array.isArray(data?.data) ? data.data : [];
  return {
    items,
    unreadCount: typeof data?.unread_count === 'number' ? data.unread_count : 0,
    totalCount: typeof data?.total_count === 'number' ? data.total_count : items.length,
    skip: opts.skip,
  };
}

const KEY = 'staff-notifications';

export function useStaffNotifications(
  vendorId: number | undefined,
  userId: number | undefined,
  tab: NotificationTab,
  search: string,
) {
  return useInfiniteQuery({
    queryKey: [KEY, 'list', vendorId, userId, tab, search],
    queryFn: ({ pageParam }) => fetchPage(vendorId!, userId!, { tab, search, skip: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = last.skip + last.items.length;
      return last.items.length === PAGE_SIZE && next < last.totalCount ? next : undefined;
    },
    enabled: !!vendorId && !!userId,
  });
}

/** Unread count for the dashboard bell (one tiny request). */
export function useStaffUnreadCount(vendorId: number | undefined, userId: number | undefined) {
  return useQuery({
    queryKey: [KEY, 'unread', vendorId, userId],
    queryFn: async () =>
      (await fetchPage(vendorId!, userId!, { tab: 'all', search: '', skip: 0, take: 1 }))
        .unreadCount,
    enabled: !!vendorId && !!userId,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

type ListData = InfiniteData<Page, number>;

/** Mark ids read: optimistic in every cached list, then PATCH. */
export function useMarkNotificationsRead(userId: number | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ids: number[]) => {
      if (!userId || !ids.length) return;
      if (ids.length === 1) {
        await apiClient.patch(`/notifications/${ids[0]}/read`, { user_id: userId });
      } else {
        await apiClient.patch('/notifications/read-bulk', { ids, user_id: userId });
      }
    },
    onMutate: async (ids) => {
      const idSet = new Set(ids);
      await queryClient.cancelQueries({ queryKey: [KEY, 'list'] });
      const snapshots = queryClient.getQueriesData<ListData>({ queryKey: [KEY, 'list'] });
      let newlyRead = 0;
      for (const [key, data] of snapshots) {
        if (!data) continue;
        queryClient.setQueryData<ListData>(key, {
          ...data,
          pages: data.pages.map((p) => ({
            ...p,
            items: p.items.map((n) => {
              if (!idSet.has(n.id) || n.is_read) return n;
              newlyRead += 1;
              return { ...n, is_read: true };
            }),
          })),
        });
      }
      queryClient.setQueriesData<number>({ queryKey: [KEY, 'unread'] }, (c) =>
        typeof c === 'number' ? Math.max(0, c - ids.length) : c,
      );
      return { snapshots, newlyRead };
    },
    onError: (_e, _ids, ctx) => {
      ctx?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data));
      void queryClient.invalidateQueries({ queryKey: [KEY, 'unread'] });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: [KEY, 'unread'] });
    },
  });
}
