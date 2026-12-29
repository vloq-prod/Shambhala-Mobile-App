import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, ScrollView, Text, View } from 'react-native';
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
import { GroupInfoScreen } from '@/components/group-info';
import { Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import type { ChatMember, ChatMessage } from '@/lib/chat-mock';
import { IS_DEMO } from '@/lib/demo';
import { useTheme } from '@/providers/theme-provider';
import { type ChatController, useDemoChat, useLiveChat } from '@/lib/use-chat';
import { useAppSelector } from '@/store';

// One project's group chat (client + sales executive + site supervisor).
// Signed-in clients use the chat API; the demo build uses sample data.

type LibraryAsset = {
  id: string;
  uri: string;
  filename: string;
  mediaType: 'photo' | 'video' | 'audio' | 'unknown';
  duration: number;
};

type MediaLibraryModule = typeof import('expo-media-library');

function getMediaLibrary(): MediaLibraryModule | null {
  if (!requireOptionalNativeModule('ExpoMediaLibraryNext') && !requireOptionalNativeModule('ExpoMediaLibrary')) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-media-library') as MediaLibraryModule;
  } catch {
    return null;
  }
}

type StagedMedia = {
  id?: string;
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
  isVideo: boolean;
};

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
  const [stagedMedia, setStagedMedia] = useState<StagedMedia[]>([]);
  const [libraryAssets, setLibraryAssets] = useState<LibraryAsset[]>([]);
  const [libraryStatus, setLibraryStatus] = useState<'idle' | 'loading' | 'denied' | 'unavailable' | 'ready'>('idle');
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

  const pickPhoto = async (camera: boolean, stageInTray = false) => {
    if (!stageInTray) setSheet(null);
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

    const mapped: StagedMedia[] = valid.map((asset, index) => {
      const isVideo = asset.type === 'video' || Boolean(asset.mimeType?.startsWith('video/'));
      const fallbackExt = isVideo ? 'mp4' : 'jpg';
      const fallbackMime = isVideo ? 'video/mp4' : 'image/jpeg';
      return {
        uri: asset.uri,
        name: asset.fileName ?? `${isVideo ? 'video' : 'photo'}-${Date.now()}-${index}.${fallbackExt}`,
        mimeType: asset.mimeType ?? fallbackMime,
        size: asset.fileSize,
        isVideo,
      };
    });

    if (stageInTray) {
      setStagedMedia((prev) => [...prev, ...mapped].slice(0, 10));
      return;
    }

    const replyId = reply();
    mapped.forEach((item, index) => {
      chat.sendFile(
        { uri: item.uri, name: item.name, mimeType: item.mimeType, size: item.size },
        'photo',
        index === 0 ? replyId : undefined,
      );
    });
  };

  const loadDeviceMedia = async () => {
    const MediaLibrary = getMediaLibrary();
    if (!MediaLibrary) {
      setLibraryStatus('unavailable');
      return;
    }
    setLibraryStatus('loading');
    try {
      const current = await MediaLibrary.getPermissionsAsync();
      const perm = current.granted ? current : await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        setLibraryStatus('denied');
        return;
      }
      const res = await MediaLibrary.getAssetsAsync({
        first: 45,
        mediaType: ['photo', 'video'],
        sortBy: [['creationTime', false]],
      });
      setLibraryAssets(res.assets as LibraryAsset[]);
      setLibraryStatus('ready');
    } catch {
      // Happens if running on a dev client built before expo-media-library was added.
      setLibraryStatus('unavailable');
    }
  };

  useEffect(() => {
    if (sheet === 'attach' && (libraryStatus === 'idle' || libraryStatus === 'ready')) {
      void loadDeviceMedia();
    }
  }, [sheet]);

  const toggleLibraryAsset = async (asset: LibraryAsset) => {
    const existingIndex = stagedMedia.findIndex((m) => m.id === asset.id);
    if (existingIndex >= 0) {
      setStagedMedia((prev) => prev.filter((_, i) => i !== existingIndex));
      return;
    }
    if (stagedMedia.length >= 10) {
      Alert.alert('Limit reached', 'You can select up to 10 photos or videos at once.');
      return;
    }
    const isVideo = asset.mediaType === 'video';
    let uploadUri = asset.uri;
    const MediaLibrary = getMediaLibrary();
    if (MediaLibrary) {
      try {
        const info = await MediaLibrary.getAssetInfoAsync(asset.id);
        if (info.localUri) uploadUri = info.localUri;
      } catch {
        // Fall back to asset.uri if getAssetInfoAsync fails.
      }
    }
    const ext = asset.filename.split('.').pop()?.toLowerCase();
    const mimeType = isVideo
      ? ext === 'mov'
        ? 'video/quicktime'
        : 'video/mp4'
      : ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : 'image/jpeg';

    setStagedMedia((prev) => [
      ...prev,
      {
        id: asset.id,
        uri: uploadUri,
        name: asset.filename || `${isVideo ? 'video' : 'photo'}-${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
        mimeType,
        isVideo,
      },
    ]);
  };

  const sendStagedMedia = () => {
    if (!stagedMedia.length) return;
    const replyId = reply();
    stagedMedia.forEach((item, index) => {
      chat.sendFile(
        { uri: item.uri, name: item.name, mimeType: item.mimeType, size: item.size },
        'photo',
        index === 0 ? replyId : undefined,
      );
    });
    setStagedMedia([]);
    setSheet(null);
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
    const out: Row[] = thread.workingHours ? [{ type: 'hours', key: 'hours' }] : [];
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

  const openTracker = (message?: ChatMessage) => {
    if (IS_DEMO || !thread) {
      router.navigate('/project');
      return;
    }
    const leadId = String(thread.projectId);
    const kind = message?.kind === 'auto' ? message.auto.toUpperCase() : undefined;
    const title = (message?.kind === 'auto' ? message.title : '').toLowerCase();

    let pathname:
      | '/project/[leadId]'
      | '/project/booking/[leadId]'
      | '/project/final-measurement/[leadId]'
      | '/project/client-approval/[leadId]'
      | '/project/site-readiness/[leadId]'
      | '/project/dispatch-planning/[leadId]'
      | '/project/dispatch/[leadId]'
      | '/project/pre-production/[leadId]'
      | '/project/production/[leadId]'
      | '/project/installation/[leadId]'
      | '/project/usable-handover/[leadId]'
      | '/project/handover/[leadId]'
      | '/project/servicing/[leadId]' = '/project/[leadId]';

    if (kind === 'DISPATCH') {
      pathname = '/project/dispatch/[leadId]';
    } else if (kind === 'PAYMENT') {
      router.push({ pathname: '/home/payments', params: { projectId: leadId } });
      return;
    } else if (kind === 'COMPLAINT') {
      router.push('/home/complaints');
      return;
    } else if (kind === 'VISIT') {
      if (title.includes('final measurement')) pathname = '/project/final-measurement/[leadId]';
      else if (title.includes('site readiness')) pathname = '/project/site-readiness/[leadId]';
    } else if (kind === 'STAGE') {
      if (title.includes('usable handover')) pathname = '/project/usable-handover/[leadId]';
      else if (title.includes('final handover')) pathname = '/project/handover/[leadId]';
      else if (title.includes('booking')) pathname = '/project/booking/[leadId]';
      else if (title.includes('final measurement')) pathname = '/project/final-measurement/[leadId]';
      else if (title.includes('client') || title.includes('design'))
        pathname = '/project/client-approval/[leadId]';
      else if (title.includes('site readiness')) pathname = '/project/site-readiness/[leadId]';
      else if (title.includes('dispatch planning')) pathname = '/project/dispatch-planning/[leadId]';
      else if (title.includes('pre-production')) pathname = '/project/pre-production/[leadId]';
      else if (title.includes('production')) pathname = '/project/production/[leadId]';
      else if (title.includes('installation')) pathname = '/project/installation/[leadId]';
      else if (title.includes('servicing')) pathname = '/project/servicing/[leadId]';
    }

    router.push({ pathname, params: { leadId, from: 'chat' } });
  };

  const { isDark, palette } = useTheme();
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
    <View className="flex-1" style={{ backgroundColor: isDark ? palette.background : chatCanvas }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ChatWallpaper />

      {thread ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <View className="flex-1">
            <FlatList
              ref={list}
              inverted
              showsVerticalScrollIndicator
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
                    <AutoUpdateCard message={m} onOpenTracker={() => openTracker(m)} />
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
        fallback={isDark ? 'rgba(23,18,16,0.96)' : 'rgba(250,246,242,0.97)'}
      >
        <View className="flex-row items-center gap-2 px-2" style={{ height: HEADER_HEIGHT }}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))}
            accessibilityRole="button"
            accessibilityLabel="Back to chats"
            hitSlop={6}
            className="h-11 w-9 items-center justify-center"
          >
            <Icon d={icons.chevronLeft} color={palette.primary} size={24} />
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
                  <Text
                    numberOfLines={1}
                    style={{ color: palette.text }}
                    className="font-sora-semibold text-[16px]"
                  >
                    {thread.projectName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="font-madefor text-[12px]"
                    style={{ color: typing ? colors.secondary : palette.textMuted }}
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
                <Icon d={chatIcons.phone} color={palette.primary} size={21} />
              </Pressable>
            </>
          ) : (
            <View className="flex-1" />
          )}
        </View>
      </Glass>

      {/* Attach + WhatsApp-style inline recent media drawer */}
      <BottomSheet visible={sheet === 'attach'} onClose={() => setSheet(null)}>
        <View className="flex-row pb-3 pt-1">
          <AttachOption
            icon={chatIcons.image}
            label="Gallery"
            tint="#C861FA"
            onPress={() => void pickPhoto(false, true)}
          />
          <AttachOption
            icon={chatIcons.camera}
            label="Camera"
            tint="#FF2E74"
            onPress={() => void pickPhoto(true, true)}
          />
          <AttachOption
            icon={chatIcons.file}
            label="Document"
            tint="#7F66FF"
            onPress={() => void pickDocument()}
          />
        </View>

        <View className="border-t border-primary/[0.08] pt-3">
          {stagedMedia.length ? (
            <View className="mb-2.5 flex-row items-center justify-between">
              <Text className="font-madefor-semibold text-[13px] text-primary/80">
                {`${stagedMedia.length} selected (max 10)`}
              </Text>
              <View className="flex-row items-center gap-3">
                <Pressable onPress={() => setStagedMedia([])} hitSlop={8}>
                  <Text className="font-madefor-medium text-[13px] text-primary/60">Clear</Text>
                </Pressable>
                <Pressable
                  onPress={sendStagedMedia}
                  accessibilityRole="button"
                  className="flex-row items-center gap-1.5 rounded-full px-4 py-1.5 active:opacity-85"
                  style={{ backgroundColor: colors.secondary }}
                >
                  <Icon d={chatIcons.send} color="#FFFFFF" size={14} />
                  <Text className="font-madefor-semibold text-[13px] text-white">Send</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {libraryStatus === 'ready' && libraryAssets.length > 0 ? (
            <FlatList
              data={libraryAssets}
              numColumns={4}
              keyExtractor={(a) => a.id}
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 260 }}
              columnWrapperStyle={{ gap: 3, marginBottom: 3 }}
              renderItem={({ item }) => {
                const selectedIdx = stagedMedia.findIndex((m) => m.id === item.id);
                const selected = selectedIdx >= 0;
                const isVideo = item.mediaType === 'video';
                return (
                  <Pressable
                    onPress={() => void toggleLibraryAsset(item)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    className="relative flex-1 overflow-hidden rounded-[6px] bg-[#1E1815]"
                    style={{ aspectRatio: 1 }}
                  >
                    <Image source={{ uri: item.uri }} contentFit="cover" style={{ width: '100%', height: '100%' }} />
                    {isVideo ? (
                      <View className="absolute bottom-1 left-1 flex-row items-center gap-1 rounded bg-black/65 px-1 py-0.5">
                        <Icon d={chatIcons.play} color="#FFFFFF" size={9} />
                        {item.duration ? (
                          <Text className="font-madefor text-[10px] text-white">
                            {`${Math.floor(item.duration / 60)}:${String(Math.floor(item.duration % 60)).padStart(2, '0')}`}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                    <View
                      className="absolute top-1 right-1 h-5 w-5 items-center justify-center rounded-full border border-white"
                      style={{
                        backgroundColor: selected ? colors.secondary : 'rgba(0,0,0,0.35)',
                      }}
                    >
                      {selected ? (
                        <Text className="font-madefor-bold text-[10px] text-white">{selectedIdx + 1}</Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              }}
            />
          ) : libraryStatus === 'denied' ? (
            <Pressable
              onPress={() => void loadDeviceMedia()}
              className="items-center justify-center rounded-[14px] bg-primary/[0.05] py-5"
            >
              <Text className="font-madefor-semibold text-[13px] text-primary">
                Allow photo access to browse recent images here
              </Text>
              <Text className="mt-0.5 font-madefor text-[12px] text-primary/60">
                Tap to grant permission
              </Text>
            </Pressable>
          ) : stagedMedia.length > 0 ? (
            <FlatList
              data={stagedMedia}
              numColumns={4}
              keyExtractor={(m, idx) => `${m.uri}-${idx}`}
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 260 }}
              columnWrapperStyle={{ gap: 3, marginBottom: 3 }}
              renderItem={({ item, index }) => (
                <View
                  className="relative flex-1 overflow-hidden rounded-[6px] bg-[#1E1815]"
                  style={{ aspectRatio: 1 }}
                >
                  <Image source={{ uri: item.uri }} contentFit="cover" style={{ width: '100%', height: '100%' }} />
                  {item.isVideo ? (
                    <View className="absolute bottom-1 left-1 flex-row items-center gap-1 rounded bg-black/65 px-1 py-0.5">
                      <Icon d={chatIcons.play} color="#FFFFFF" size={9} />
                    </View>
                  ) : null}
                  <Pressable
                    onPress={() => setStagedMedia((prev) => prev.filter((_, i) => i !== index))}
                    accessibilityRole="button"
                    accessibilityLabel="Remove item"
                    className="absolute top-1 right-1 h-5 w-5 items-center justify-center rounded-full bg-black/65"
                  >
                    <Icon d={chatIcons.close} color="#FFFFFF" size={11} />
                  </Pressable>
                </View>
              )}
            />
          ) : libraryStatus === 'unavailable' ? (
            <Text className="py-3 text-center font-madefor text-[12px] text-primary/55">
              Rebuild the app once (npx expo run:android) to show recent phone photos here, or tap Gallery above.
            </Text>
          ) : null}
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
        {(() => {
          if (!actionsFor || actionsFor.deleted) return null;
          const copyText =
            actionsFor.kind === 'text'
              ? actionsFor.text
              : actionsFor.kind === 'photo'
                ? actionsFor.caption ?? null
                : actionsFor.kind === 'document'
                  ? actionsFor.name
                  : actionsFor.kind === 'auto'
                    ? [actionsFor.title, actionsFor.body].filter(Boolean).join('\n')
                    : null;
          if (!copyText) return null;
          return (
            <SheetAction
              icon={chatIcons.copy}
              label="Copy"
              onPress={() => {
                void Clipboard.setStringAsync(copyText);
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                setActionsFor(null);
              }}
            />
          );
        })()}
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

      {/* Full-screen Group info (members, media, docs, links) */}
      {thread ? (
        <GroupInfoScreen
          visible={sheet === 'team'}
          thread={thread}
          onClose={() => setSheet(null)}
          onOpenMedia={(items, index) => setPhoto({ items, index })}
        />
      ) : null}

      <PhotoViewer source={photo} onClose={() => setPhoto(null)} />
    </View>
  );
}
