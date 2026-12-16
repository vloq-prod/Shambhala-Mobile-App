import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';

import { apiClient } from '@/lib/apiClient';
import type {
  ClientComplaint,
  ComplaintCompletion,
  ComplaintMedia,
  ComplaintProject,
  InfoRequest,
} from '@/lib/complaints-mock';
import { useAppSelector } from '@/store';

// Client complaints API: /furnixcrm-mobile-app/client/complaints. Responses use
// the UI's complaint types (complaints-mock.ts); media come as signed URLs.

export const COMPLAINTS_PATH = '/furnixcrm-mobile-app/client/complaints';

const LIST_KEY = ['client-complaints'] as const;
const META_KEY = ['client-complaints-meta'] as const;
const detailKey = (id: number) => ['client-complaint', id] as const;

type ApiMedia = { id: string; kind: 'photo' | 'video'; url: string };

export type ApiComplaint = Omit<ClientComplaint, 'media' | 'info_requests' | 'completion'> & {
  media: ApiMedia[];
  info_requests: (Omit<InfoRequest, 'reply'> & {
    reply: { at: string; text: string; media: ApiMedia[] } | null;
  })[];
  completion: (Omit<ComplaintCompletion, 'media'> & { media: ApiMedia[] }) | null;
};

export interface ComplaintMeta {
  enabled: boolean;
  projects: ComplaintProject[];
}

const toMedia = (m: ApiMedia): ComplaintMedia => ({
  id: m.id,
  kind: m.kind,
  source: { uri: m.url },
});

export const fromApi = (c: ApiComplaint): ClientComplaint => ({
  ...c,
  media: c.media.map(toMedia),
  info_requests: c.info_requests.map((q) => ({
    ...q,
    reply: q.reply ? { ...q.reply, media: q.reply.media.map(toMedia) } : null,
  })),
  completion: c.completion ? { ...c.completion, media: c.completion.media.map(toMedia) } : null,
});

/** Readable message for a failed request. */
export function complaintError(error: unknown) {
  if (isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string' && message) return message;
    if (!error.response) return 'No connection. Check your internet and try again.';
  }
  return 'Something went wrong. Please try again.';
}

const useSignedInClient = () =>
  useAppSelector(
    (s) =>
      Boolean(s.auth.token) &&
      (s.auth.accountType === 'client' || s.auth.accountType === 'architect'),
  );

export function useComplaintMetaQuery() {
  const enabled = useSignedInClient();
  return useQuery({
    queryKey: META_KEY,
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: ComplaintMeta }>(`${COMPLAINTS_PATH}/meta`);
      return data.data;
    },
  });
}

export function useComplaintListQuery() {
  const enabled = useSignedInClient();
  return useQuery({
    queryKey: LIST_KEY,
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: { complaints: ApiComplaint[] } }>(
        COMPLAINTS_PATH,
      );
      return data.data.complaints.map(fromApi);
    },
  });
}

export function useComplaintQuery(id: number) {
  const enabled = useSignedInClient() && Number.isSafeInteger(id) && id > 0;
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: detailKey(id),
    enabled,
    // Signed media URLs expire, so the screen refreshes while it's open.
    refetchInterval: 60_000,
    initialData: () =>
      queryClient.getQueryData<ClientComplaint[]>(LIST_KEY)?.find((c) => c.id === id),
    initialDataUpdatedAt: () => queryClient.getQueryState(LIST_KEY)?.dataUpdatedAt,
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: { complaint: ApiComplaint } }>(
        `${COMPLAINTS_PATH}/${id}`,
      );
      return fromApi(data.data.complaint);
    },
  });
}

/** React Native's FormData takes { uri, name, type } for files. */
function filePart(m: ComplaintMedia, i: number) {
  const uri = typeof m.source === 'object' && m.source && 'uri' in m.source ? m.source.uri : '';
  const type = m.mime ?? (m.kind === 'video' ? 'video/mp4' : 'image/jpeg');
  const ext = type.split('/')[1]?.replace('quicktime', 'mov').replace('jpeg', 'jpg') ?? 'jpg';
  return { uri, name: m.name ?? `${m.kind}-${i + 1}.${ext}`, type } as unknown as Blob;
}

function form(data: Record<string, unknown>, files: ComplaintMedia[]) {
  const body = new FormData();
  body.append('data', JSON.stringify(data));
  files.forEach((m, i) => body.append('files', filePart(m, i)));
  return body;
}

const multipart = { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180_000 };

/** Calls one complaint endpoint and puts the updated complaint into the cache. */
export function useComplaintRequests() {
  const queryClient = useQueryClient();

  const store = (complaint: ApiComplaint) => {
    const c = fromApi(complaint);
    queryClient.setQueryData(detailKey(c.id), c);
    queryClient.setQueryData<ClientComplaint[]>(LIST_KEY, (list) =>
      list ? [c, ...list.filter((x) => x.id !== c.id)] : [c],
    );
    void queryClient.invalidateQueries({ queryKey: LIST_KEY });
    return c;
  };

  const post = async (path: string, body: Record<string, unknown> | FormData) => {
    const { data } = await apiClient.post<{ data: { complaint: ApiComplaint } }>(
      `${COMPLAINTS_PATH}${path}`,
      body,
      body instanceof FormData ? multipart : undefined,
    );
    return store(data.data.complaint);
  };

  return {
    create: (data: Record<string, unknown>, media: ComplaintMedia[]) => post('', form(data, media)),
    reply: (id: number, text: string, media: ComplaintMedia[]) =>
      post(`/${id}/reply`, form({ text }, media)),
    approveCharges: (id: number, charge: string, preference: 'pay_now' | 'pay_at_visit') =>
      post(`/${id}/charges/approve`, { charge, preference, approved: true }),
    pay: (id: number, charge: string, screenshot: ComplaintMedia) =>
      post(`/${id}/payments`, form({ charge }, [screenshot])),
    acceptQuotation: (id: number, payment: 'pay_now' | 'at_completion' | null) =>
      post(`/${id}/quotation/accept`, { payment }),
    rejectQuotation: (id: number, reason: string) => post(`/${id}/quotation/reject`, { reason }),
    feedback: (
      id: number,
      payload:
        | {
            satisfied?: boolean;
            rating?: number;
            remarks: string | null;
            answers?: { question_id: number; star_rating: number }[];
            overall_rating_id?: number;
          }
        | boolean,
      rating?: number,
      remarks?: string | null,
    ) =>
      post(
        `/${id}/feedback`,
        typeof payload === 'boolean'
          ? { satisfied: payload, rating, remarks: remarks ?? null }
          : payload,
      ),
    cancel: (id: number, reason: string) => post(`/${id}/cancel`, { reason }),
  };
}

/** After a complaint push: refresh what's on screen. */
export function refreshComplaints(
  queryClient: ReturnType<typeof useQueryClient>,
  complaintId?: number,
) {
  void queryClient.invalidateQueries({ queryKey: LIST_KEY });
  if (complaintId) void queryClient.invalidateQueries({ queryKey: detailKey(complaintId) });
}
