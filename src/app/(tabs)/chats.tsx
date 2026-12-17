import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  chatIcons,
  chatMuted,
  FacePile,
  listTime,
  previewOf,
  ProjectAvatar,
  Ticks,
} from '@/components/chat';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { BrandMark, Icon } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { useChatThreads } from '@/lib/chat-api';
import { type ChatMember, chatThreads, type Delivery, memberById } from '@/lib/chat-mock';
import { IS_DEMO } from '@/lib/demo';
import { useTheme } from '@/providers/theme-provider';

// Chats tab: one group chat per booking, WhatsApp-style list. Signed-in
// clients see their chats from the API; the demo build shows sample chats.

const searchIcon = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.35-4.35';

interface ListRow {
  projectId: number;
  projectName: string;
  leadCode: string;
  members: ChatMember[];
  unread: number;
  typing: string | null;
  last: { at: string; text: string; own: boolean; delivery?: Delivery } | null;
}

/** Sample chats in the shape of a list row. */
function demoRows(): ListRow[] {
  return chatThreads.map((t) => {
    const m = t.messages[t.messages.length - 1];
    const author = m.kind === 'auto' ? null : memberById(t, m.senderId);
    const prefix =
      m.kind === 'auto' ? 'Shambhala: ' : author ? `${author.name.split(' ')[0]}: ` : '';
    return {
      projectId: t.projectId,
      projectName: t.projectName,
      leadCode: t.leadCode,
      members: t.members,
      unread: t.unread,
      typing: t.typingId ? (memberById(t, t.typingId)?.name ?? null) : null,
      last: {
        at: m.at,
        text: `${prefix}${previewOf(m)}`,
        own: m.kind !== 'auto' && m.senderId === null,
        delivery: m.delivery,
      },
    };
  });
}

export default function ChatsScreen() {
  const padding = useTabScreenPadding();
  const { isDark, palette } = useTheme();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const live = useChatThreads();

  const rows: ListRow[] = IS_DEMO
    ? demoRows()
    : (live.data ?? []).map((t) => ({
        projectId: t.lead_id,
        projectName: t.project_name,
        leadCode: t.lead_code ?? '',
        members: t.members.map((m) => ({ ...m, phone: m.phone ?? '' })),
        unread: t.unread,
        typing: t.typing[0] ?? null,
        last: t.last_message
          ? {
              at: t.last_message.at,
              text:
                t.last_message.sender === 'client'
                  ? (t.last_message.preview ?? '')
                  : `${t.last_message.sender === 'system' ? 'Shambhala' : t.last_message.sender.split(' ')[0]}: ${t.last_message.preview ?? ''}`,
              own: t.last_message.sender === 'client',
              delivery: t.last_message.delivery ?? undefined,
            }
          : null,
      }));

  const q = query.trim().toLowerCase();
  const unreadChats = rows.filter((t) => t.unread > 0).length;
  const shown = rows
    .filter((t) => (filter === 'unread' ? t.unread > 0 : true))
    .filter(
      (t) =>
        !q ||
        t.projectName.toLowerCase().includes(q) ||
        t.leadCode.toLowerCase().includes(q) ||
        t.members.some((m) => m.name.toLowerCase().includes(q)),
    );

  return (
    <View className="flex-1" style={{ backgroundColor: isDark ? palette.background : '#FFFFFF' }}>
      <ScrollView
        {...tabScrollProps}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...padding, flexGrow: 1 }}
        refreshControl={
          IS_DEMO ? undefined : (
            <RefreshControl
              refreshing={live.isRefetching}
              onRefresh={() => void live.refetch()}
              tintColor={colors.secondary}
            />
          )
        }
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          <View className="px-5">
            <Text
              accessibilityRole="header"
              style={{ color: palette.text }}
              className="font-sora-semibold text-[30px] leading-[38px] tracking-[-1px]"
            >
              Chats
              <Text className="text-secondary">.</Text>
            </Text>

            {/* Search */}
            <View
              className="mt-4 h-11 flex-row items-center gap-2.5 rounded-full px-4"
              style={{ backgroundColor: palette.surfaceMuted }}
            >
              <Icon d={searchIcon} color={palette.textMuted} size={18} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search"
                placeholderTextColor={palette.textMuted}
                style={{ color: palette.text }}
                className="flex-1 font-madefor text-[15px]"
                accessibilityLabel="Search chats"
                returnKeyType="search"
              />
            </View>

            {/* Filters */}
            <View className="mt-3 flex-row gap-2">
              {(['all', 'unread'] as const).map((f) => {
                const active = filter === f;
                return (
                  <Pressable
                    key={f}
                    onPress={() => setFilter(f)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    className="rounded-full px-4 py-1.5"
                    style={{
                      backgroundColor: active ? 'rgba(226,88,39,0.16)' : palette.surfaceMuted,
                    }}
                  >
                    <Text
                      className="font-madefor-semibold text-[13px]"
                      style={{ color: active ? colors.secondary : palette.textMuted }}
                    >
                      {f === 'all' ? 'All' : `Unread${unreadChats ? ` ${unreadChats}` : ''}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View className="mt-3">
            {!IS_DEMO && live.isPending ? (
              <View className="items-center pt-16">
                <ActivityIndicator color={colors.secondary} />
              </View>
            ) : !IS_DEMO && live.isError && !rows.length ? (
              <View className="items-center px-6 pt-16">
                <Text className="text-center font-madefor text-[15px] text-primary/60">
                  We couldn’t load your chats right now.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void live.refetch()}
                  className="mt-4 min-h-11 justify-center rounded-full border border-primary/20 px-5 active:opacity-70"
                >
                  <Text className="font-madefor-medium text-[14px] text-primary">Try again</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {shown.map((t, i) => (
                  <ChatRow key={t.projectId} row={t} last={i === shown.length - 1} />
                ))}
                {shown.length === 0 ? (
                  <Text className="px-6 pt-16 text-center font-madefor text-[15px] text-primary/60">
                    {q
                      ? 'No chats match your search.'
                      : filter === 'unread'
                        ? 'No unread chats.'
                        : 'Your project chat will appear here once your booking is confirmed.'}
                  </Text>
                ) : null}
              </>
            )}
          </View>

          <View className="mt-6 flex-row items-center justify-center gap-1.5 px-8">
            <Icon d={chatIcons.info} color={chatMuted} size={13} />
            <Text className="text-center font-madefor text-[12px]" style={{ color: chatMuted }}>
              Each project has its own chat with your project team.
            </Text>
          </View>

          <BrandMark />
        </View>
      </ScrollView>
    </View>
  );
}

function ChatRow({ row, last }: { row: ListRow; last: boolean }) {
  const { palette } = useTheme();
  const unread = row.unread > 0;
  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: '/chat/[projectId]', params: { projectId: String(row.projectId) } })
      }
      accessibilityRole="button"
      accessibilityLabel={`${row.projectName} chat${unread ? `, ${row.unread} unread` : ''}`}
      className="flex-row items-center gap-3.5 pl-5 active:opacity-80"
    >
      <ProjectAvatar projectId={row.projectId} size={54} />
      <View
        className="flex-1 py-3.5 pr-5"
        style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: palette.border }}
      >
        <View className="flex-row items-center justify-between gap-3">
          <Text
            numberOfLines={1}
            style={{ color: palette.text }}
            className="flex-1 font-sora-semibold text-[16px]"
          >
            {row.projectName}
          </Text>
          {row.last ? (
            <Text
              className={`font-madefor text-[12px] ${unread ? 'font-madefor-semibold' : ''}`}
              style={{ color: unread ? colors.secondary : palette.textMuted }}
            >
              {listTime(row.last.at)}
            </Text>
          ) : null}
        </View>
        <View className="mt-1 flex-row items-center gap-1.5">
          {row.typing ? (
            <Text
              numberOfLines={1}
              className="flex-1 font-madefor-medium text-[14px] text-secondary"
            >
              {`${row.typing.split(' ')[0]} is typing…`}
            </Text>
          ) : (
            <>
              {row.last?.own ? <Ticks delivery={row.last.delivery} /> : null}
              <Text
                numberOfLines={1}
                className="flex-1 font-madefor text-[14px]"
                style={{ color: palette.textMuted }}
              >
                {row.last ? row.last.text : 'Say hello to your project team 👋'}
              </Text>
            </>
          )}
          {unread ? (
            <View
              className="h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5"
              style={{ backgroundColor: colors.secondary }}
            >
              <Text className="font-madefor-bold text-[12px] text-white">{row.unread}</Text>
            </View>
          ) : null}
        </View>
        <View className="mt-1.5 flex-row items-center gap-2">
          <FacePile members={row.members} />
          <Text
            numberOfLines={1}
            className="flex-1 font-madefor text-[11px]"
            style={{ color: palette.textMuted }}
          >
            {`${row.leadCode}${row.members.length ? ` · ${row.members.map((m) => m.name.split(' ')[0]).join(', ')} & you` : ''}`}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
