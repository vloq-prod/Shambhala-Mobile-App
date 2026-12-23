import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import Reanimated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Avatar,
  chatIcons,
  chatMuted,
  dayLabel,
  type PhotoMsg,
  ProjectAvatar,
  roleColor,
  timeOf,
} from '@/components/chat';
import { UniversalDocumentViewer } from '@/components/file-viewer/UniversalDocumentViewer';
import { Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { type ChatMessage, type ChatThread, memberById } from '@/lib/chat-mock';
import { useTheme } from '@/providers/theme-provider';

type TabKey = 'photos' | 'videos' | 'docs' | 'links';

const LINK_RE = /(https?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+)/gi;

function cleanUrl(raw: string) {
  const trimmed = raw.replace(/[.,!?;:)\]]+$/, '').trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

type DocMsg = Extract<ChatMessage, { kind: 'document' }>;

type LinkItem = {
  id: string;
  url: string;
  host: string;
  sender: string;
  at: string;
};

const cardShadow = {
  shadowColor: '#493630',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
} as const;

export function GroupInfoScreen({
  visible,
  thread,
  onClose,
  onOpenMedia,
}: {
  visible: boolean;
  thread: ChatThread;
  onClose: () => void;
  onOpenMedia: (items: PhotoMsg[], index: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const [sharedOpen, setSharedOpen] = useState(false);
  const [tab, setTab] = useState<TabKey>('photos');
  const [docViewer, setDocViewer] = useState<DocMsg | null>(null);
  const mediaViewportH = useRef(0);
  const mediaContentH = useRef(0);
  const hideThumbTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thumbOpacity = useSharedValue(0);
  const thumbTop = useSharedValue(8);
  const thumbHeight = useSharedValue(40);
  const thumbStyle = useAnimatedStyle(() => ({
    opacity: thumbOpacity.value,
    top: thumbTop.value,
    height: thumbHeight.value,
  }));

  const updateMediaThumb = (scrollY: number) => {
    const vh = mediaViewportH.current;
    const ch = mediaContentH.current;
    if (vh <= 0 || ch <= vh) {
      thumbOpacity.value = withTiming(0, { duration: 150 });
      return;
    }
    const track = Math.max(0, vh - 16);
    const h = Math.max(36, Math.min(track, (vh / ch) * track));
    const maxScroll = Math.max(1, ch - vh);
    const ratio = Math.min(1, Math.max(0, scrollY / maxScroll));
    thumbHeight.value = h;
    thumbTop.value = 8 + ratio * (track - h);
    thumbOpacity.value = withTiming(1, { duration: 100 });
    if (hideThumbTimer.current) clearTimeout(hideThumbTimer.current);
    hideThumbTimer.current = setTimeout(() => {
      thumbOpacity.value = withTiming(0, { duration: 250 });
    }, 900);
  };

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sharedOpen) {
        setSharedOpen(false);
        return true;
      }
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, sharedOpen, onClose]);

  const { photoItems, videoItems, docItems, linkItems } = useMemo(() => {
    const photos: PhotoMsg[] = [];
    const videos: PhotoMsg[] = [];
    const docs: DocMsg[] = [];
    const links: LinkItem[] = [];

    for (let i = thread.messages.length - 1; i >= 0; i--) {
      const m = thread.messages[i];
      if (m.deleted) continue;

      if (m.kind === 'photo') {
        if (m.isVideo) videos.push(m);
        else photos.push(m);
        if (m.caption) {
          const found = m.caption.match(LINK_RE) ?? [];
          found.forEach((raw, idx) => {
            const url = cleanUrl(raw);
            let host = url;
            try {
              host = new URL(url).hostname.replace(/^www\./, '');
            } catch {
              // keep raw
            }
            const sender = m.senderId === null ? 'You' : (memberById(thread, m.senderId)?.name ?? 'Team');
            links.push({ id: `${m.id}-c-${idx}`, url, host, sender, at: m.at });
          });
        }
      } else if (m.kind === 'document') {
        docs.push(m);
      } else if (m.kind === 'text') {
        const found = m.text.match(LINK_RE) ?? [];
        found.forEach((raw, idx) => {
          const url = cleanUrl(raw);
          let host = url;
          try {
            host = new URL(url).hostname.replace(/^www\./, '');
          } catch {
            // keep raw
          }
          const sender = m.senderId === null ? 'You' : (memberById(thread, m.senderId)?.name ?? 'Team');
          links.push({ id: `${m.id}-${idx}`, url, host, sender, at: m.at });
        });
      }
    }
    return { photoItems: photos, videoItems: videos, docItems: docs, linkItems: links };
  }, [thread]);

  const mediaPreview = useMemo(
    () =>
      [...photoItems.map((item, idx) => ({ item, isVideo: false, idx })), ...videoItems.map((item, idx) => ({ item, isVideo: true, idx }))].slice(0, 8),
    [photoItems, videoItems],
  );

  if (!visible) return null;

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'photos', label: 'Photos', count: photoItems.length },
    { key: 'videos', label: 'Videos', count: videoItems.length },
    { key: 'docs', label: 'Docs', count: docItems.length },
    { key: 'links', label: 'Links', count: linkItems.length },
  ];
  const totalShared = photoItems.length + videoItems.length + docItems.length + linkItems.length;
  const openShared = (initialTab: TabKey) => {
    setTab(initialTab);
    setSharedOpen(true);
  };

  return (
    <Reanimated.View
      entering={FadeIn.duration(180)}
      className="absolute inset-0 z-50"
      style={{ backgroundColor: palette.background, paddingTop: insets.top }}
    >
      {/* Top bar */}
      <View
        className="flex-row items-center gap-2.5 px-3 py-2.5"
        style={{ borderBottomWidth: 1, borderBottomColor: palette.border }}
      >
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Back to chat"
          hitSlop={6}
          className="h-10 w-10 items-center justify-center rounded-full active:opacity-75"
          style={[cardShadow, { backgroundColor: palette.surface }]}
        >
          <Icon d={icons.chevronLeft} color={palette.primary} size={22} />
        </Pressable>
        <Text className="font-sora-semibold text-[18px]" style={{ color: palette.text }}>
          Group info
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 28 }}
      >
        {/* Group hero card */}
        <View
          className="mx-4 mt-4 items-center rounded-[24px] px-5 pb-5 pt-6"
          style={[cardShadow, { backgroundColor: palette.surface }]}
        >
          <View className="rounded-[28px] border-2 border-secondary/20 p-1">
            <ProjectAvatar projectId={thread.projectId} size={86} />
          </View>
          <Text className="mt-3.5 text-center font-sora-bold text-[21px]" style={{ color: palette.text }}>
            {thread.projectName}
          </Text>

          <View className="mt-2 flex-row flex-wrap items-center justify-center gap-2">
            <View className="rounded-full px-3 py-1" style={{ backgroundColor: palette.surfaceMuted }}>
              <Text className="font-madefor-semibold text-[12px]" style={{ color: palette.textMuted }}>
                {thread.leadCode}
              </Text>
            </View>
            <View className="rounded-full px-3 py-1" style={{ backgroundColor: 'rgba(226, 88, 39, 0.12)' }}>
              <Text className="font-madefor-semibold text-[12px]" style={{ color: colors.secondary }}>
                {`${thread.members.length + 1} participants`}
              </Text>
            </View>
          </View>

          {thread.workingHours ? (
            <View
              className="mt-3.5 flex-row items-center gap-2 rounded-[12px] px-3.5 py-2"
              style={{ backgroundColor: palette.surfaceMuted }}
            >
              <Icon d={chatIcons.clock} color={palette.textMuted} size={14} />
              <Text className="flex-1 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                {thread.workingHours}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Members */}
        <View className="mx-4 mt-5">
          <Text
            className="mb-2.5 px-1 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
            style={{ color: palette.textMuted }}
          >
            {`Participants · ${thread.members.length + 1}`}
          </Text>
          <View
            className="overflow-hidden rounded-[20px]"
            style={[cardShadow, { backgroundColor: palette.surface }]}
          >
            {thread.members.map((m, i) => (
              <View
                key={m.id}
                className="flex-row items-center gap-3 px-4 py-3.5"
                style={i ? { borderTopWidth: 1, borderTopColor: palette.border } : undefined}
              >
                <Avatar name={m.name} size={42} />
                <View className="flex-1">
                  <Text className="font-sora-semibold text-[15px]" style={{ color: palette.text }}>
                    {m.name}
                  </Text>
                  <View className="mt-0.5 flex-row items-center gap-1.5">
                    <Text className="font-madefor-medium text-[12px]" style={{ color: roleColor[m.role] }}>
                      {m.role}
                    </Text>
                    {m.online ? (
                      <View className="flex-row items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5">
                        <View className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <Text className="font-madefor-semibold text-[10px] text-emerald-700">online</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                {m.phone ? (
                  <Pressable
                    onPress={() => Linking.openURL(`tel:${m.phone}`).catch(() => undefined)}
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${m.name}`}
                    className="h-10 w-10 items-center justify-center rounded-full active:opacity-75"
                    style={{ backgroundColor: 'rgba(226, 88, 39, 0.12)' }}
                  >
                    <Icon d={chatIcons.phone} color={colors.secondary} size={17} />
                  </Pressable>
                ) : null}
              </View>
            ))}
            <View
              className="flex-row items-center gap-3 px-4 py-3.5"
              style={{ borderTopWidth: 1, borderTopColor: palette.border }}
            >
              <View
                className="h-[42px] w-[42px] items-center justify-center rounded-full"
                style={{ backgroundColor: colors.secondary }}
              >
                <Text className="font-sora-semibold text-[14px] text-white">You</Text>
              </View>
              <View className="flex-1">
                <Text className="font-sora-semibold text-[15px]" style={{ color: palette.text }}>
                  You
                </Text>
                <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                  Client
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Shared Media, Docs & Links Summary Card */}
        <View className="mx-4 mt-6">
          <Text
            className="mb-2.5 px-1 font-madefor-semibold text-[12px] uppercase tracking-[0.6px]"
            style={{ color: palette.textMuted }}
          >
            Shared in chat
          </Text>

          <View
            className="overflow-hidden rounded-[20px] p-4"
            style={[cardShadow, { backgroundColor: palette.surface }]}
          >
            <Pressable
              onPress={() => openShared('photos')}
              accessibilityRole="button"
              accessibilityLabel="Open media, links and docs"
              className="flex-row items-center justify-between active:opacity-75"
            >
              <Text className="font-sora-semibold text-[15px]" style={{ color: palette.text }}>
                Media, links & docs
              </Text>
              <View className="flex-row items-center gap-1">
                <Text className="font-madefor-semibold text-[13px]" style={{ color: palette.textMuted }}>
                  {totalShared}
                </Text>
                <View style={{ transform: [{ rotate: '180deg' }] }}>
                  <Icon d={icons.chevronLeft} color={palette.textMuted} size={16} />
                </View>
              </View>
            </Pressable>

            {mediaPreview.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingTop: 12 }}
              >
                {mediaPreview.map(({ item, isVideo, idx }) => (
                  <Pressable
                    key={item.id}
                    onPress={() => onOpenMedia(isVideo ? videoItems : photoItems, idx)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={isVideo ? 'Open video' : 'Open photo'}
                    className="relative overflow-hidden rounded-[12px] bg-[#1E1815] active:opacity-85"
                    style={{ width: 72, height: 72 }}
                  >
                    <Image source={item.image} contentFit="cover" style={{ width: '100%', height: '100%' }} />
                    {isVideo ? (
                      <View className="absolute inset-0 items-center justify-center bg-black/25">
                        <View className="h-7 w-7 items-center justify-center rounded-full bg-black/65 pl-0.5">
                          <Icon d={chatIcons.play} color="#FFFFFF" size={12} />
                        </View>
                      </View>
                    ) : null}
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            <View
              className="mt-3 flex-row flex-wrap gap-2 pt-3"
              style={{ borderTopWidth: 1, borderTopColor: palette.border }}
            >
              {tabs.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => openShared(t.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${t.label}`}
                  className="rounded-full px-3 py-1.5 active:opacity-75"
                  style={{ backgroundColor: palette.surfaceMuted }}
                >
                  <Text className="font-madefor-semibold text-[12px]" style={{ color: palette.textMuted }}>
                    {`${t.label} (${t.count})`}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>

      {sharedOpen ? (
        <Reanimated.View
          entering={FadeIn.duration(160)}
          className="absolute inset-0 z-10 flex-1"
          style={{ backgroundColor: palette.background, paddingTop: insets.top }}
        >
          {/* Top bar */}
          <View
            className="flex-row items-center gap-2.5 px-3 py-2.5"
            style={{ borderBottomWidth: 1, borderBottomColor: palette.border }}
          >
            <Pressable
              onPress={() => setSharedOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Back to group info"
              hitSlop={6}
              className="h-10 w-10 items-center justify-center rounded-full active:opacity-75"
              style={[cardShadow, { backgroundColor: palette.surface }]}
            >
              <Icon d={icons.chevronLeft} color={palette.primary} size={22} />
            </Pressable>
            <Text className="font-sora-semibold text-[18px]" style={{ color: palette.text }}>
              Media, links & docs
            </Text>
          </View>

          {/* Sticky segmented pill tab bar */}
          <View className="mx-4 mt-3">
            <View
              className="flex-row rounded-[16px] p-1"
              style={[cardShadow, { backgroundColor: palette.surface }]}
            >
              {tabs.map((t) => {
                const active = tab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setTab(t.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    className="flex-1 items-center justify-center rounded-[12px] py-2"
                    style={{
                      backgroundColor: active ? colors.secondary : 'transparent',
                    }}
                  >
                    <Text
                      className="font-madefor-semibold text-[12px]"
                      style={{ color: active ? '#FFFFFF' : chatMuted }}
                      numberOfLines={1}
                    >
                      {`${t.label} (${t.count})`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View
            className="relative flex-1"
            onLayout={(e) => {
              mediaViewportH.current = e.nativeEvent.layout.height;
            }}
          >
            <ScrollView
              className="flex-1"
              showsVerticalScrollIndicator={false}
              scrollEventThrottle={16}
              onContentSizeChange={(_, h) => {
                mediaContentH.current = h;
              }}
              onScroll={(e) => updateMediaThumb(e.nativeEvent.contentOffset.y)}
              contentContainerStyle={{ flexGrow: 1, paddingBottom: Math.max(insets.bottom, 16) + 24 }}
            >
            {tab === 'photos' ? (
              photoItems.length ? (
                <View className="mx-4 mt-3 flex-row flex-wrap gap-1.5">
                  {photoItems.map((item, index) => (
                    <Pressable
                      key={item.id}
                      onPress={() => onOpenMedia(photoItems, index)}
                      accessibilityRole="imagebutton"
                      accessibilityLabel="Open photo"
                      className="overflow-hidden rounded-[12px] bg-[#1E1815] active:opacity-85"
                      style={[{ width: '32%', aspectRatio: 1 }, cardShadow]}
                    >
                      <Image source={item.image} contentFit="cover" style={{ width: '100%', height: '100%' }} />
                    </Pressable>
                  ))}
                </View>
              ) : (
                <EmptyState icon={chatIcons.image} label="No photos shared yet" />
              )
            ) : tab === 'videos' ? (
              videoItems.length ? (
                <View className="mx-4 mt-3 flex-row flex-wrap gap-1.5">
                  {videoItems.map((item, index) => (
                    <Pressable
                      key={item.id}
                      onPress={() => onOpenMedia(videoItems, index)}
                      accessibilityRole="imagebutton"
                      accessibilityLabel="Open video"
                      className="relative overflow-hidden rounded-[12px] bg-[#1E1815] active:opacity-85"
                      style={[{ width: '32%', aspectRatio: 1 }, cardShadow]}
                    >
                      <Image source={item.image} contentFit="cover" style={{ width: '100%', height: '100%' }} />
                      <View className="absolute inset-0 items-center justify-center bg-black/25">
                        <View className="h-9 w-9 items-center justify-center rounded-full bg-black/65 pl-0.5">
                          <Icon d={chatIcons.play} color="#FFFFFF" size={16} />
                        </View>
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <EmptyState icon={chatIcons.play} label="No videos shared yet" />
              )
            ) : tab === 'docs' ? (
              docItems.length ? (
                <View className="mx-4 mt-3 gap-2.5">
                  {docItems.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        if (item.fileUrl) setDocViewer(item);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${item.name}`}
                      className="flex-row items-center gap-3 rounded-[16px] px-4 py-3.5 active:opacity-80"
                      style={[cardShadow, { backgroundColor: palette.surface }]}
                    >
                      <View
                        className="h-11 w-10 items-center justify-center rounded-[10px]"
                        style={{ backgroundColor: '#E5484D' }}
                      >
                        <Text className="font-sora-bold text-[10px] text-white">DOC</Text>
                      </View>
                      <View className="flex-1">
                        <Text numberOfLines={1} className="font-madefor-semibold text-[14px]" style={{ color: palette.text }}>
                          {item.name}
                        </Text>
                        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                          {[item.size, `${dayLabel(item.at)} · ${timeOf(item.at)}`].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Icon d={chatIcons.chevronLeft} color={palette.textMuted} size={16} />
                    </Pressable>
                  ))}
                </View>
              ) : (
                <EmptyState icon={chatIcons.file} label="No documents shared yet" />
              )
            ) : linkItems.length ? (
              <View className="mx-4 mt-3 gap-2.5">
                {linkItems.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => Linking.openURL(item.url).catch(() => undefined)}
                    accessibilityRole="link"
                    accessibilityLabel={`Open ${item.host}`}
                    className="flex-row items-center gap-3 rounded-[16px] px-4 py-3.5 active:opacity-80"
                    style={[cardShadow, { backgroundColor: palette.surface }]}
                  >
                    <View
                      className="h-10 w-10 items-center justify-center rounded-[12px]"
                      style={{ backgroundColor: 'rgba(226, 88, 39, 0.14)' }}
                    >
                      <Icon d={chatIcons.clip} color={colors.secondary} size={18} />
                    </View>
                    <View className="flex-1">
                      <Text numberOfLines={1} className="font-madefor-semibold text-[14px]" style={{ color: colors.secondary }}>
                        {item.url}
                      </Text>
                      <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                        {`${item.host} · ${item.sender} · ${dayLabel(item.at)}`}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : (
              <EmptyState icon={chatIcons.clip} label="No links shared yet" />
            )}
            </ScrollView>
            <Reanimated.View
              pointerEvents="none"
              style={[
                thumbStyle,
                {
                  position: 'absolute',
                  right: 3,
                  width: 4,
                  borderRadius: 999,
                  backgroundColor: 'rgba(73, 54, 48, 0.38)',
                },
              ]}
            />
          </View>
        </Reanimated.View>
      ) : null}

      {docViewer && docViewer.fileUrl ? (
        <UniversalDocumentViewer
          visible
          file={{
            name: docViewer.name,
            url: docViewer.fileUrl,
            size: docViewer.size,
          }}
          onClose={() => setDocViewer(null)}
        />
      ) : null}
    </Reanimated.View>
  );
}

function EmptyState({ icon, label }: { icon: string; label: string }) {
  const { palette } = useTheme();
  return (
    <View
      className="mx-4 mt-3 items-center justify-center rounded-[18px] px-6 py-8"
      style={{ backgroundColor: palette.surface }}
    >
      <View
        className="mb-2 h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: palette.surfaceMuted }}
      >
        <Icon d={icon} color={palette.textMuted} size={20} />
      </View>
      <Text className="text-center font-madefor text-[13px]" style={{ color: palette.textMuted }}>
        {label}
      </Text>
    </View>
  );
}
