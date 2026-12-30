import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { apiClient } from '@/lib/apiClient';
import {
  type ApiConversation,
  type ApiMessage,
  CHATS_PATH,
  teamOf,
  toUiMessage,
  useChatThreads,
} from '@/lib/chat-api';
import {
  type ChatMember,
  type ChatMessage,
  type ChatThread,
  chatThreads,
  demoReplies,
} from '@/lib/chat-mock';
import { setActiveChat } from '@/lib/push';
import type { VoiceRecording } from '@/lib/voice';

// The conversation screen's data: a live controller backed by the chat API,
// and a demo controller (sample data, simulated replies) for the demo build.

export type OutgoingFile = { uri: string; name: string; mimeType: string; size?: number };

export interface ChatController {
  thread: ChatThread | null;
  /** Unread messages when the chat was opened: the divider goes above them. */
  unreadFrom: { id: string; count: number } | null;
  typing: ChatMember | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
  loadOlder: () => void;
  sendText: (text: string, replyTo?: string) => void;
  sendFile: (file: OutgoingFile, kind: 'photo' | 'document', replyTo?: string) => void;
  sendVoice: (recording: VoiceRecording, replyTo?: string) => void;
  remove: (message: ChatMessage) => void;
  react: (message: ChatMessage, emoji: string) => void;
  onTyping: () => void;
  /** Called when a team reply arrives (the screen counts them while scrolled up). */
  onIncoming: (listener: () => void) => () => void;
}

const WORKING_HOURS = 'The team usually replies between 10 AM and 7 PM';
const POLL_MS = 3000;

/* ---------------------------------- Live ---------------------------------- */

export function useLiveChat(leadId: number): ChatController {
  const queryClient = useQueryClient();
  const threads = useChatThreads();
  const [messages, setMessages] = useState<ApiMessage[]>([]);
  const [pending, setPending] = useState<ChatMessage[]>([]);
  const [meta, setMeta] = useState<Pick<
    ApiConversation,
    'members' | 'lead' | 'typing' | 'has_more' | 'working_hours'
  > | null>(null);
  const [unreadFrom, setUnreadFrom] = useState<ChatController['unreadFrom']>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const lastId = useRef(0);
  const readId = useRef(0);
  const loadingOlder = useRef(false);
  const lastTyping = useRef(0);
  const listeners = useRef(new Set<() => void>());
  const path = `${CHATS_PATH}/${leadId}`;
  const onIncoming = useCallback((listener: () => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const markRead = useCallback(
    (id: number) => {
      if (id <= readId.current) return;
      readId.current = id;
      apiClient
        .post(`${path}/read`, { last_id: id })
        .then(() => queryClient.invalidateQueries({ queryKey: ['client-chat-threads'] }))
        .catch(() => undefined);
    },
    [path, queryClient],
  );

  const load = useCallback(
    () =>
      apiClient
        .get<{ data: ApiConversation }>(`${path}/messages`)
        .then(({ data }) => {
          const c = data.data;
          setMessages(c.messages);
          setMeta({
            members: c.members,
            lead: c.lead,
            typing: c.typing,
            has_more: c.has_more,
            working_hours: c.working_hours,
          });
          lastId.current = c.messages.at(-1)?.id ?? 0;
          const unread = c.messages.filter((m) => !m.own && m.id > c.your_read_id && !m.deleted);
          setUnreadFrom(unread.length ? { id: String(unread[0].id), count: unread.length } : null);
          readId.current = c.your_read_id;
          markRead(lastId.current);
          setError(false);
        })
        .catch(() => setError(true))
        .finally(() => setLoading(false)),
    [path, markRead],
  );

  const poll = useCallback(async () => {
    if (!lastId.current && loading) return;
    try {
      const { data } = await apiClient.get<{ data: ApiConversation }>(`${path}/messages`, {
        params: { after: lastId.current },
      });
      const c = data.data;
      const state = new Map(c.recent_state.map((s) => [s.id, s]));
      setMessages((prev) => {
        const updated = prev.map((m) => {
          const s = state.get(m.id);
          return s ? { ...m, ...s } : m;
        });
        const known = new Set(updated.map((m) => m.id));
        return [...updated, ...c.messages.filter((m) => !known.has(m.id))];
      });
      setMeta((prev) => (prev ? { ...prev, members: c.members, typing: c.typing } : prev));
      if (c.messages.length) {
        lastId.current = c.messages.at(-1)!.id;
        if (c.messages.some((m) => !m.own)) listeners.current.forEach((l) => l());
        if (AppState.currentState === 'active') markRead(lastId.current);
      }
    } catch {
      // Keep the conversation on screen; the next poll retries.
    }
  }, [path, loading, markRead]);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll while the chat is on screen and the app is in the foreground. Pushes
  // for this chat show no banner meanwhile; the message appears in the list.
  useFocusEffect(
    useCallback(() => {
      setActiveChat(leadId);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') setActiveChat(leadId);
      });
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void poll();
      }, POLL_MS);
      return () => {
        sub.remove();
        clearInterval(timer);
        setActiveChat(null);
      };
    }, [poll, leadId]),
  );

  const loadOlder = useCallback(async () => {
    if (!meta?.has_more || loadingOlder.current || !messages.length) return;
    loadingOlder.current = true;
    try {
      const { data } = await apiClient.get<{ data: ApiConversation }>(`${path}/messages`, {
        params: { before: messages[0].id },
      });
      setMessages((prev) => [...data.data.messages, ...prev]);
      setMeta((m) => (m ? { ...m, has_more: data.data.has_more } : m));
    } catch {
      // Older history can be retried by scrolling again.
    } finally {
      loadingOlder.current = false;
    }
  }, [meta, messages, path]);

  /** Shows the message at once, then replaces it with the server's copy. */
  const submit = useCallback(
    async (draft: ChatMessage, request: () => Promise<ApiMessage>) => {
      setPending((p) => [...p, draft]);
      try {
        const saved = await request();
        setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
        lastId.current = Math.max(lastId.current, saved.id);
        void queryClient.invalidateQueries({ queryKey: ['client-chat-threads'] });
      } catch {
        setPending((p) =>
          p.map((m) => (m.id === draft.id ? ({ ...m, failed: true } as ChatMessage) : m)),
        );
        return;
      }
      setPending((p) => p.filter((m) => m.id !== draft.id));
    },
    [queryClient],
  );

  const draftBase = (replyTo?: string) => ({
    id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    senderId: null,
    delivery: 'sending' as const,
    ...(replyTo ? { replyTo } : {}),
  });

  const sendText = useCallback(
    (text: string, replyTo?: string) =>
      void submit({ ...draftBase(replyTo), kind: 'text', text }, async () => {
        const { data } = await apiClient.post<{ data: ApiMessage }>(`${path}/messages`, {
          text,
          ...(replyTo ? { reply_to_id: Number(replyTo) } : {}),
        });
        return data.data;
      }),
    [path, submit],
  );

  const sendFile = useCallback(
    (file: OutgoingFile, kind: 'photo' | 'document', replyTo?: string) => {
      const draft: ChatMessage =
        kind === 'photo'
          ? {
              ...draftBase(replyTo),
              kind: 'photo',
              image: { uri: file.uri },
              isVideo: file.mimeType.startsWith('video/'),
            }
          : { ...draftBase(replyTo), kind: 'document', name: file.name, size: '' };
      void submit(draft, async () => {
        const form = new FormData();
        // React Native's FormData accepts { uri, name, type } for files.
        form.append('file', {
          uri: file.uri,
          name: file.name,
          type: file.mimeType,
        } as unknown as Blob);
        if (replyTo) form.append('data', JSON.stringify({ reply_to_id: Number(replyTo) }));
        const { data } = await apiClient.post<{ data: ApiMessage }>(`${path}/messages`, form, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 120_000,
        });
        return data.data;
      });
    },
    [path, submit],
  );

  const sendVoice = useCallback(
    (rec: VoiceRecording, replyTo?: string) =>
      void submit(
        { ...draftBase(replyTo), kind: 'voice', seconds: rec.seconds, fileUrl: rec.uri },
        async () => {
          const form = new FormData();
          form.append('file', {
            uri: rec.uri,
            name: `voice-note-${Date.now()}.m4a`,
            type: 'audio/mp4',
          } as unknown as Blob);
          form.append(
            'data',
            JSON.stringify({
              duration_sec: rec.seconds,
              ...(replyTo ? { reply_to_id: Number(replyTo) } : {}),
            }),
          );
          const { data } = await apiClient.post<{ data: ApiMessage }>(`${path}/messages`, form, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 120_000,
          });
          return data.data;
        },
      ),
    [path, submit],
  );

  const remove = useCallback(
    (message: ChatMessage) => {
      setMessages((prev) =>
        prev.map((m) => (String(m.id) === message.id ? { ...m, deleted: true } : m)),
      );
      apiClient.delete(`${path}/messages/${message.id}`).catch(() => void load());
    },
    [path, load],
  );

  const react = useCallback(
    (message: ChatMessage, emoji: string) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (String(m.id) !== message.id) return m;
          const others = m.reactions
            .map((x) => (x.mine ? { ...x, count: x.count - 1, mine: false } : x))
            .filter((x) => x.count > 0);
          const had = m.reactions.some((x) => x.mine && x.emoji === emoji);
          if (had) return { ...m, reactions: others };
          const hit = others.find((x) => x.emoji === emoji);
          return {
            ...m,
            reactions: hit
              ? others.map((x) =>
                  x.emoji === emoji ? { ...x, count: x.count + 1, mine: true } : x,
                )
              : [...others, { emoji, count: 1, mine: true }],
          };
        }),
      );
      apiClient.post(`${path}/messages/${message.id}/reactions`, { emoji }).catch(() => undefined);
    },
    [path],
  );

  const onTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTyping.current < 3000) return;
    lastTyping.current = now;
    apiClient.post(`${path}/typing`).catch(() => undefined);
  }, [path]);

  const threadInfo = threads.data?.find((t) => t.lead_id === leadId);
  const thread = useMemo<ChatThread | null>(() => {
    if (!meta) return null;
    return {
      projectId: leadId,
      projectName: threadInfo?.project_name ?? 'Your project',
      leadCode: meta.lead.lead_code ?? '',
      members: teamOf(meta.members, messages),
      workingHours: meta.working_hours ?? threadInfo?.working_hours ?? '',
      unread: 0,
      messages: [...messages.map(toUiMessage), ...pending],
    };
  }, [meta, messages, pending, leadId, threadInfo?.project_name, threadInfo?.working_hours]);

  const typingName = meta?.typing[0];
  const typing =
    typingName && thread ? (thread.members.find((m) => m.name === typingName) ?? null) : null;

  return {
    thread,
    unreadFrom,
    typing,
    loading,
    error,
    retry: () => {
      setLoading(true);
      void load();
    },
    loadOlder: () => void loadOlder(),
    sendText,
    sendFile,
    sendVoice,
    remove,
    react,
    onTyping,
    onIncoming,
  };
}

/* ---------------------------------- Demo ---------------------------------- */

/** Sample conversation; sending, ticks, typing and team replies are simulated. */
export function useDemoChat(projectId: number): ChatController {
  const source = chatThreads.find((t) => t.projectId === projectId) ?? chatThreads[0];
  const [thread, setThread] = useState<ChatThread>(source);
  const [typing, setTyping] = useState<ChatMember | null>(null);
  const [unreadFrom] = useState(() => {
    const id = source.unread
      ? source.messages[source.messages.length - source.unread]?.id
      : undefined;
    return id ? { id, count: source.unread } : null;
  });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const replyIndex = useRef(0);
  const listeners = useRef(new Set<() => void>());
  const onIncoming = useCallback((listener: () => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));

  const update = (id: string, patch: Partial<ChatMessage>) =>
    setThread((t) => ({
      ...t,
      messages: t.messages.map((m) => (m.id === id ? ({ ...m, ...patch } as ChatMessage) : m)),
    }));

  const send = (
    draft: DistributiveOmit<ChatMessage, 'id' | 'at' | 'senderId' | 'delivery'>,
    replyTo?: string,
  ) => {
    const id = `local-${Date.now()}`;
    const message = {
      ...draft,
      id,
      at: new Date().toISOString(),
      senderId: null,
      delivery: 'sending',
      ...(replyTo ? { replyTo } : {}),
    } as ChatMessage;
    setThread((t) => ({ ...t, messages: [...t.messages, message] }));

    const responder = thread.members[replyIndex.current % thread.members.length];
    later(500, () => update(id, { delivery: 'sent' }));
    later(1300, () => update(id, { delivery: 'delivered' }));
    later(2600, () => {
      update(id, { delivery: 'read' });
      setTyping(responder);
    });
    later(5200, () => {
      setTyping(null);
      const text = demoReplies[replyIndex.current % demoReplies.length];
      replyIndex.current += 1;
      listeners.current.forEach((l) => l());
      setThread((t) => ({
        ...t,
        messages: [
          ...t.messages,
          {
            id: `reply-${Date.now()}`,
            kind: 'text',
            text,
            at: new Date().toISOString(),
            senderId: responder.id,
          },
        ],
      }));
    });
  };

  return {
    thread,
    unreadFrom,
    typing,
    loading: false,
    error: false,
    retry: () => undefined,
    loadOlder: () => undefined,
    sendText: (text, replyTo) => send({ kind: 'text', text }, replyTo),
    sendFile: (file, kind, replyTo) =>
      send(
        kind === 'photo'
          ? { kind: 'photo', image: { uri: file.uri } }
          : {
              kind: 'document',
              name: file.name,
              size: file.size ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : '',
            },
        replyTo,
      ),
    // The demo keeps the recording on the phone, so it plays back for real.
    sendVoice: (rec, replyTo) =>
      send({ kind: 'voice', seconds: rec.seconds, fileUrl: rec.uri }, replyTo),
    remove: (message) => update(message.id, { deleted: true }),
    react: (message, emoji) =>
      setThread((t) => ({
        ...t,
        messages: t.messages.map((m) => {
          if (m.id !== message.id) return m;
          const others = (m.reactions ?? [])
            .map((x) => (x.mine ? { ...x, count: x.count - 1, mine: false } : x))
            .filter((x) => x.count > 0);
          if (m.reactions?.some((x) => x.mine && x.emoji === emoji))
            return { ...m, reactions: others } as ChatMessage;
          const hit = others.find((x) => x.emoji === emoji);
          const reactions = hit
            ? others.map((x) => (x.emoji === emoji ? { ...x, count: x.count + 1, mine: true } : x))
            : [...others, { emoji, count: 1, mine: true }];
          return { ...m, reactions } as ChatMessage;
        }),
      })),
    onTyping: () => undefined,
    onIncoming,
  };
}

// Omit that keeps each member of a union separate.
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
