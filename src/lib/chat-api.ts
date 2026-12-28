import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';
import type { AutoKind, ChatMember, ChatMessage, ChatRole, Delivery } from '@/lib/chat-mock';
import { IS_DEMO } from '@/lib/demo';
import { useAppSelector } from '@/store';

// Client chat API: /furnixcrm-mobile-app/client/chats. Responses are mapped to
// the UI's chat types (chat-mock.ts) so the same components render both.

export const CHATS_PATH = '/furnixcrm-mobile-app/client/chats';

type ApiSender =
  | { type: 'client' }
  | { type: 'system' }
  | { type: 'staff'; id: number; name: string; role: string };

export interface ApiMember {
  id: number;
  name: string;
  role: 'Sales Executive' | 'Site Supervisor' | 'Architect' | 'Client';
  phone: string | null;
  online: boolean;
}

export interface ApiMessage {
  id: number;
  at: string;
  sender: ApiSender;
  own: boolean;
  kind: 'TEXT' | 'PHOTO' | 'DOCUMENT' | 'VOICE' | 'AUTO';
  text: string | null;
  file: { url: string; name: string | null; size: number | null; mime: string | null } | null;
  duration_sec: number | null;
  auto: {
    kind: 'STAGE' | 'VISIT' | 'DISPATCH' | 'PAYMENT' | 'COMPLAINT';
    title: string | null;
  } | null;
  reply_to_id: number | null;
  deleted: boolean;
  reactions: { emoji: string; count: number; mine: boolean }[];
  delivery: 'sent' | 'delivered' | 'read' | null;
}

export interface ApiConversation {
  room_id: number;
  lead: { id: number; lead_code: string | null; client_name: string };
  members: ApiMember[];
  working_hours?: string | null;
  typing: string[];
  messages: ApiMessage[];
  recent_state: {
    id: number;
    deleted: boolean;
    reactions: ApiMessage['reactions'];
    delivery: ApiMessage['delivery'];
  }[];
  receipts: { delivered: number; read: number };
  your_read_id: number;
  has_more: boolean;
}

export interface ApiThread {
  lead_id: number;
  lead_code: string | null;
  project_name: string;
  members: ApiMember[];
  working_hours?: string | null;
  unread: number;
  typing: string[];
  last_message: {
    at: string;
    preview: string | null;
    sender: string;
    delivery: Delivery | null;
  } | null;
}

/* --------------------------------- Mapping -------------------------------- */

const formatSize = (bytes: number | null) =>
  !bytes
    ? ''
    : bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** API message -> UI message. Staff senders keep their user id; the client is null; CRM updates 0. */
export function toUiMessage(m: ApiMessage): ChatMessage {
  const base = {
    id: String(m.id),
    at: m.at,
    senderId: m.own
      ? null
      : m.sender.type === 'system'
        ? 0
        : m.sender.type === 'staff'
          ? m.sender.id
          : null,
    delivery: (m.own ? (m.delivery ?? 'sent') : undefined) as Delivery | undefined,
    replyTo: m.reply_to_id ? String(m.reply_to_id) : undefined,
    deleted: m.deleted,
    reactions: m.reactions,
    fileUrl: m.file?.url,
  };
  switch (m.kind) {
    case 'AUTO':
      return {
        ...base,
        kind: 'auto',
        auto: (m.auto?.kind.toLowerCase() ?? 'stage') as AutoKind,
        title: m.auto?.title ?? 'Project update',
        body: m.text ?? '',
      };
    case 'PHOTO':
      return {
        ...base,
        kind: 'photo',
        image: m.file ? { uri: m.file.url } : { uri: '' },
        caption: m.text ?? undefined,
        isVideo: Boolean(m.file?.mime?.startsWith('video/')),
      };
    case 'DOCUMENT':
      return {
        ...base,
        kind: 'document',
        name: m.file?.name ?? 'Document',
        size: formatSize(m.file?.size ?? null),
      };
    case 'VOICE':
      return { ...base, kind: 'voice', seconds: m.duration_sec ?? 0 };
    default:
      return { ...base, kind: 'text', text: m.text ?? '' };
  }
}

/** Team shown in the chat: assigned members, plus anyone else from the team who wrote. */
export function teamOf(members: ApiMember[], messages: ApiMessage[]): ChatMember[] {
  const list: ChatMember[] = members.map((m) => ({ ...m, phone: m.phone ?? '', online: m.online }));
  for (const msg of messages) {
    if (
      msg.sender.type === 'staff' &&
      !list.some((m) => m.id === (msg.sender as { id: number }).id)
    ) {
      const s = msg.sender;
      const role: ChatRole =
        s.role === 'Sales Executive' ||
        s.role === 'Site Supervisor' ||
        s.role === 'Architect' ||
        s.role === 'Client'
          ? s.role
          : 'Team';
      list.push({ id: s.id, name: s.name, role, phone: '' });
    }
  }
  return list;
}

/* ---------------------------------- Hooks --------------------------------- */

export function useChatThreads(enabled = true) {
  const accountType = useAppSelector((state) => state.auth.accountType);
  const canChat = accountType === 'client' || accountType === 'architect';
  return useQuery({
    queryKey: ['client-chat-threads', accountType],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: ApiThread[] }>(CHATS_PATH);
      return data.data;
    },
    enabled: enabled && canChat && !IS_DEMO,
    refetchInterval: 8000,
  });
}

/** Total unread messages across the client's chats (Chats tab badge). */
export function useChatUnreadTotal() {
  const threads = useChatThreads();
  return (threads.data ?? []).reduce((n, t) => n + t.unread, 0);
}
