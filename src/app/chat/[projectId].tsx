import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Reanimated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AttachOption,
  AutoUpdateCard,
  Avatar,
  BottomSheet,
  chatCanvas,
  chatIcons,
  chatMuted,
  ChatWallpaper,
  Composer,
  DateChip,
  dayLabel,
  MediaAlbumBubble,
  MessageBubble,
  PhotoViewer,
  type PhotoMsg,
  type PhotoViewerSource,
  ProjectAvatar,
  ReactionBar,
  roleColor,
  ScrollDownButton,
  SheetAction,
  TypingBubble,
  UnreadDivider,
  WorkingHoursNote,
} from '@/components/chat';
import { Glass } from '@/components/glass';
import { Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import type { ChatMember, ChatMessage } from '@/lib/chat-mock';
import { IS_DEMO } from '@/lib/demo';
import { type ChatController, useDemoChat, useLiveChat } from '@/lib/use-chat';
import { useAppSelector } from '@/store';

// One project's group chat (client + sales executive + site supervisor).
// Signed-in clients use the chat API; the demo build uses sample data.

type Row =
  | { type: 'date'; key: string; label: string }
  | { type: 'hours'; key: string }
  | { type: 'typing'; key: string; member: ChatMember }
  | { type: 'unread'; key: string; count: number }
  | { type: 'msg'; key: string; message: ChatMessage; showAuthor: boolean }
  | { type: 'album'; key: string; messages: PhotoMsg[]; showAuthor: boolean };

const HEADER_HEIGHT = 62;

export default function ChatRoute() {
  const signedIn = useAppSelector((state) => Boolean(state.auth.token));
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const id = Number(projectId);
  if (!signedIn && !IS_DEMO) return <Redirect href="/sign-in" />;
  return IS_DEMO ? <DemoChat projectId={id} /> : <LiveChat leadId={id} />;
}

function DemoChat({ projectId }: { projectId: number }) {
  return <ChatView chat={useDemoChat(projectId)} />;
}

function LiveChat({ leadId }: { leadId: number }) {
  return <ChatView chat={useLiveChat(leadId)} />;
}

function ChatView({ chat }: { chat: ChatController }) {
  const insets = useSafeAreaInsets();
  const { thread, typing, unreadFrom } = chat;
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [actionsFor, setActionsFor] = useState<ChatMessage | null>(null);
  const [photo, setPhoto] = useState<PhotoViewerSource>(null);
  const [sheet, setSheet] = useState<'attach' | 'team' | null>(null);
  const list = useRef<FlatList<Row>>(null);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const [newWhileAway, setNewWhileAway] = useState(0);
  const away = useRef(false);
  // Only messages sent or received in this session animate in.
  const [openedAt] = useState(() => Date.now());

  const { onIncoming } = chat;
  useEffect(
    () =>
      onIncoming(() => {
        if (away.current) setNewWhileAway((n) => n + 1);
      }),
    [onIncoming],
  );

  const reply = () => {
    const id = replyTo?.id;
    setReplyTo(null);
    return id;
  };

  const pickPhoto = async (camera: boolean) => {
    setSheet(null);
    if (camera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera access needed', 'Allow camera access in Settings to send photos.');
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = camera
      ? { mediaTypes: ['images', 'videos'], quality: 0.8 }
      : {
          mediaTypes: ['images', 'videos'],
          allowsMultipleSelection: true,
          selectionLimit: 10,
          quality: 0.8,
        };
    const result = camera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets.length) return;

    const maxBytes = 25 * 1024 * 1024;
    const valid = result.assets.filter((a) => !a.fileSize || a.fileSize <= maxBytes);
    if (valid.length < result.assets.length) {
      Alert.alert('File too large', 'Files larger than 25 MB were skipped.');
    }
    if (!valid.length) return;

    const replyId = reply();
    valid.forEach((asset, index) => {
      const isVideo = asset.type === 'video' || asset.mimeType?.startsWith('video/');
      const fallbackExt = isVideo ? 'mp4' : 'jpg';
      const fallbackMime = isVideo ? 'video/mp4' : 'image/jpeg';
      chat.sendFile(
        {
          uri: asset.uri,
          name: asset.fileName ?? `${isVideo ? 'video' : 'photo'}-${Date.now()}-${index}.${fallbackExt}`,
          mimeType: asset.mimeType ?? fallbackMime,
          size: asset.fileSize,
        },
        'photo',
        index === 0 ? replyId : undefined,
      );
    });
  };

  const pickDocument = async () => {
    setSheet(null);
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });
    const file = result.canceled ? null : result.assets[0];
    if (!file) return;
    if (file.size && file.size > 25 * 1024 * 1024) {
      Alert.alert('File too large', 'Please send a PDF smaller than 25 MB.');
      return;
    }
    chat.sendFile(
      {
        uri: file.uri,
        name: file.name,
        mimeType: file.mimeType ?? 'application/pdf',
        size: file.size,
      },
      'document',
      reply(),
    );
  };

  // Newest first for the inverted list: messages with date chips, the unread
  // divider and the working-hours note at the very top.
  const rows = useMemo<Row[]>(() => {
    if (!thread) return [];
    const out: Row[] = [{ type: 'hours', key: 'hours' }];
    let lastDay = '';
    let lastSender: number | null | undefined;
    const isGroupableMedia = (m: ChatMessage): m is PhotoMsg =>
      m.kind === 'photo' && !m.deleted && !m.caption && !m.replyTo;

    for (let i = 0; i < thread.messages.length; i++) {
      const m = thread.messages[i];
      const day = dayLabel(m.at);
      if (day !== lastDay) {
        out.push({ type: 'date', key: `d-${m.id}`, label: day });
        lastDay = day;
        lastSender = undefined;
      }
      if (unreadFrom?.id === m.id) {
        out.push({ type: 'unread', key: 'unread', count: unreadFrom.count });
        lastSender = undefined;
      }
      if (isGroupableMedia(m)) {
        const album: PhotoMsg[] = [m];
        const baseTime = new Date(m.at).getTime();
        while (i + 1 < thread.messages.length) {
          const next = thread.messages[i + 1];
          if (
            !isGroupableMedia(next) ||
            next.senderId !== m.senderId ||
            dayLabel(next.at) !== day ||
            unreadFrom?.id === next.id ||
            Math.abs(new Date(next.at).getTime() - baseTime) > 2 * 60 * 1000
          ) {
            break;
          }
          album.push(next);
          i++;
        }
        if (album.length >= 2) {
          out.push({
            type: 'album',
            key: `album-${album[0].id}`,
            messages: album,
            showAuthor: m.senderId !== lastSender,
          });
          lastSender = m.senderId;
          continue;
        }
      }
      const sender = m.kind === 'auto' ? undefined : m.senderId;
      out.push({ type: 'msg', key: m.id, message: m, showAuthor: sender !== lastSender });
      lastSender = sender;
    }
    if (typing) out.push({ type: 'typing', key: 'typing', member: typing });
    return out.reverse();
  }, [thread, typing, unreadFrom]);

  const openTracker = () =>
    IS_DEMO || !thread
      ? router.navigate('/project')
      : router.navigate({
          pathname: '/project/[leadId]',
          params: { leadId: String(thread.projectId) },
        });

  const headerHeight = insets.top + HEADER_HEIGHT;
  const memberNames = thread
    ? `${thread.members.map((m) => m.name.split(' ')[0]).join(', ')}${thread.members.length ? ', ' : ''}You`
    : '';
  const canDelete =
    actionsFor &&
    actionsFor.kind !== 'auto' &&
    actionsFor.senderId === null &&
    !actionsFor.deleted &&
    !actionsFor.id.startsWith('pending-');

  return (
    <View className="flex-1" style={{ backgroundColor: chatCanvas }}>
      <StatusBar style="dark" />
      <ChatWallpaper />

      {thread ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <View className="flex-1">
            <FlatList
              ref={list}
              inverted
              data={rows}
              keyExtractor={(r) => r.key}
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingTop: 8, paddingBottom: headerHeight + 8 }}
              scrollEventThrottle={100}
              onEndReached={chat.loadOlder}
              onEndReachedThreshold={0.3}
              onScroll={(e) => {
                const isAway = e.nativeEvent.contentOffset.y > 240;
                away.current = isAway;
                if (isAway !== awayFromBottom) setAwayFromBottom(isAway);
                if (!isAway && newWhileAway) setNewWhileAway(0);
              }}
              renderItem={({ item }) => {
                if (item.type === 'date') return <DateChip label={item.label} />;
                if (item.type === 'hours') return <WorkingHoursNote text={thread.workingHours} />;
                if (item.type === 'typing') return <TypingBubble member={item.member} />;
                if (item.type === 'unread') return <UnreadDivider count={item.count} />;
                if (item.type === 'album') {
                  const first = item.messages[0];
                  const row = (
                    <MediaAlbumBubble
                      messages={item.messages}
                      thread={thread}
                      showAuthor={item.showAuthor}
                      onLongPress={(target) => setActionsFor(target)}
                      onReply={() => setReplyTo(first)}
                      onOpenItem={(index) => setPhoto({ items: item.messages, index })}
                    />
                  );
                  return new Date(first.at).getTime() > openedAt ? (
                    <Reanimated.View entering={FadeInDown.duration(220)}>{row}</Reanimated.View>
                  ) : (
                    row
                  );
                }
                const m = item.message;
                const row =
                  m.kind === 'auto' ? (
                    <AutoUpdateCard message={m} onOpenTracker={openTracker} />
                  ) : (
                    <MessageBubble
                      message={m}
                      thread={thread}
                      showAuthor={item.showAuthor}
                      onLongPress={() => setActionsFor(m)}
                      onReply={() => setReplyTo(m)}
                      onOpenPhoto={setPhoto}
                    />
                  );
                return new Date(m.at).getTime() > openedAt ? (
                  <Reanimated.View entering={FadeInDown.duration(220)}>{row}</Reanimated.View>
                ) : (
                  row
                );
              }}
            />
            {awayFromBottom ? (
              <View className="absolute bottom-3 right-3">
                <ScrollDownButton
                  count={newWhileAway}
                  onPress={() => {
                    list.current?.scrollToOffset({ offset: 0, animated: true });
                    setNewWhileAway(0);
                  }}
                />
              </View>
            ) : null}
          </View>
          <Composer
            replyingTo={replyTo}
            thread={thread}
            onCancelReply={() => setReplyTo(null)}
            onSendText={(text) => chat.sendText(text, reply())}
            onSendVoice={(rec) => chat.sendVoice(rec, reply())}
            onAttach={() => setSheet('attach')}
            onCamera={() => void pickPhoto(true)}
            onTyping={chat.onTyping}
          />
        </KeyboardAvoidingView>
      ) : (
        <View
          className="flex-1 items-center justify-center px-8"
          style={{ paddingTop: headerHeight }}
        >
          {chat.error ? (
            <>
              <Text className="text-center font-madefor text-[15px] text-primary/70">
                We couldn’t open this chat right now.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={chat.retry}
                className="mt-4 min-h-11 justify-center rounded-full border border-primary/20 bg-white px-5 active:opacity-70"
              >
                <Text className="font-madefor-medium text-[14px] text-primary">Try again</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator color={colors.secondary} />
          )}
        </View>
      )}

      {/* Header: Liquid Glass on iOS 26+, messages scroll underneath it. */}
      <Glass
        style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top }}
        fallback="rgba(250,246,242,0.97)"
      >
        <View className="flex-row items-center gap-2 px-2" style={{ height: HEADER_HEIGHT }}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))}
            accessibilityRole="button"
            accessibilityLabel="Back to chats"
            hitSlop={6}
            className="h-11 w-9 items-center justify-center"
          >
            <Icon d={icons.chevronLeft} color={colors.primary} size={24} />
          </Pressable>
          {thread ? (
            <>
              <Pressable
                onPress={() => setSheet('team')}
                accessibilityRole="button"
                accessibilityLabel={`${thread.projectName}, group info`}
                className="flex-1 flex-row items-center gap-2.5"
              >
                <ProjectAvatar projectId={thread.projectId} size={40} />
                <View className="flex-1">
                  <Text numberOfLines={1} className="font-sora-semibold text-[16px] text-primary">
                    {thread.projectName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="font-madefor text-[12px]"
                    style={{ color: typing ? colors.secondary : chatMuted }}
                  >
                    {typing ? `${typing.name.split(' ')[0]} is typing…` : memberNames}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => setSheet('team')}
                accessibilityRole="button"
                accessibilityLabel="Call your team"
                hitSlop={6}
                className="h-11 w-11 items-center justify-center"
              >
                <Icon d={chatIcons.phone} color={colors.primary} size={21} />
              </Pressable>
            </>
          ) : (
            <View className="flex-1" />
          )}
        </View>
      </Glass>

      {/* Attach */}
      <BottomSheet visible={sheet === 'attach'} onClose={() => setSheet(null)}>
        <View className="flex-row pb-4 pt-2">
          <AttachOption
            icon={chatIcons.file}
            label="Document"
            tint="#7F66FF"
            onPress={() => void pickDocument()}
          />
          <AttachOption
            icon={chatIcons.camera}
            label="Camera"
            tint="#FF2E74"
            onPress={() => void pickPhoto(true)}
          />
          <AttachOption
            icon={chatIcons.image}
            label="Gallery"
            tint="#C861FA"
            onPress={() => void pickPhoto(false)}
          />
        </View>
      </BottomSheet>

      {/* Message options */}
      <BottomSheet visible={!!actionsFor} onClose={() => setActionsFor(null)}>
        {actionsFor && actionsFor.kind !== 'auto' && !actionsFor.id.startsWith('pending-') ? (
          <ReactionBar
            selected={actionsFor.reactions?.find((x) => x.mine)?.emoji}
            onPick={(emoji) => {
              chat.react(actionsFor, emoji);
              setActionsFor(null);
            }}
          />
        ) : null}
        <SheetAction
          icon={chatIcons.reply}
          label="Reply"
          onPress={() => {
            setReplyTo(actionsFor);
            setActionsFor(null);
          }}
        />
        {canDelete ? (
          <SheetAction
            icon={chatIcons.trash}
            label="Delete for everyone"
            danger
            onPress={() => {
              if (actionsFor) chat.remove(actionsFor);
              setActionsFor(null);
            }}
          />
        ) : null}
      </BottomSheet>

      {/* Group info / call */}
      {thread ? (
        <BottomSheet visible={sheet === 'team'} onClose={() => setSheet(null)}>
          <View className="mb-4 items-center">
            <ProjectAvatar projectId={thread.projectId} size={72} />
            <Text className="mt-2.5 font-sora-semibold text-[19px] text-primary">
              {thread.projectName}
            </Text>
            <Text className="mt-0.5 font-madefor text-[13px]" style={{ color: chatMuted }}>
              {`${thread.leadCode} · Group · ${thread.members.length + 1} participants`}
            </Text>
          </View>
          <View className="overflow-hidden rounded-[18px] bg-white">
            {thread.members.map((m, i) => (
              <View
                key={m.id}
                className={`flex-row items-center gap-3 px-4 py-3 ${i ? 'border-t border-primary/[0.08]' : ''}`}
              >
                <Avatar name={m.name} size={40} />
                <View className="flex-1">
                  <Text className="font-sora-semibold text-[15px] text-primary">{m.name}</Text>
                  <Text className="font-madefor text-[12px]" style={{ color: roleColor[m.role] }}>
                    {m.role}
                    {m.online ? <Text className="text-emerald-600"> ● online</Text> : null}
                  </Text>
                </View>
                {m.phone ? (
                  <Pressable
                    onPress={() => Linking.openURL(`tel:${m.phone}`).catch(() => undefined)}
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${m.name}`}
                    className="h-10 w-10 items-center justify-center rounded-full bg-secondary/10"
                  >
                    <Icon d={chatIcons.phone} color={colors.secondary} size={17} />
                  </Pressable>
                ) : null}
              </View>
            ))}
            <View className="flex-row items-center gap-3 border-t border-primary/[0.08] px-4 py-3">
              <View className="h-10 w-10 items-center justify-center rounded-full bg-secondary">
                <Text className="font-sora-semibold text-[14px] text-white">You</Text>
              </View>
              <Text className="font-sora-semibold text-[15px] text-primary">You</Text>
            </View>
          </View>
          <Text
            className="mt-3 px-1 text-center font-madefor text-[12px]"
            style={{ color: chatMuted }}
          >
            {thread.workingHours}
          </Text>
        </BottomSheet>
      ) : null}

      <PhotoViewer source={photo} onClose={() => setPhoto(null)} />
    </View>
  );
}
