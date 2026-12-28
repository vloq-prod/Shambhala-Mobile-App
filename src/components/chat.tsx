import { format, isToday, isYesterday, parseISO } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { type PropsWithChildren, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, {
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { scheduleOnRN } from 'react-native-worklets';

import { FurnitureWallpaper } from '@/components/furniture-wallpaper';
import { useTheme } from '@/providers/theme-provider';

import { Glass } from '@/components/glass';
import { UniversalDocumentViewer } from '@/components/file-viewer/UniversalDocumentViewer';
import { UniversalImageViewer } from '@/components/file-viewer/UniversalImageViewer';
import { Icon } from '@/components/project-ui';
import { projectPhoto } from '@/constants/dashboard-images';
import { colors } from '@/constants/theme';
import {
  type AutoKind,
  type ChatMember,
  type ChatMessage,
  type ChatRole,
  type ChatThread,
  type Delivery,
  memberById,
} from '@/lib/chat-mock';
import { type VoiceRecording, useVoicePlayback, useVoiceRecorder, waveformFor } from '@/lib/voice';

// Chat building blocks: WhatsApp-style bubbles in the Shambhala palette.

// WhatsApp-like palette, warmed to the brand: peach outgoing bubbles with
// dark text, white incoming bubbles, grey ticks that turn blue once read.
export const chatMuted = '#7A6862';
export const chatCanvas = '#EFE7DE';
const ownBubble = '#FFE2D1';
const tickGrey = '#8C7B74';
const readTick = '#53BDEB';

export const chatIcons = {
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  plus: 'M12 5v14M5 12h14',
  clip: 'm21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48',
  mic: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  camera:
    'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  image: 'M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6M15.5 8.5h.01',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h4',
  play: 'M7 4v16l13-8z',
  pause: 'M8 5v14M16 5v14',
  reply: 'M9 17 4 12l5-5M20 18v-2a4 4 0 0 0-4-4H4',
  copy: 'M9 9h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
  close: 'M18 6 6 18M6 6l12 12',
  lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z',
  chevronUp: 'm18 15-6-6-6 6',
  chevronLeft: 'm15 18-6-6 6-6',
  check: 'M20 6 9 17l-5-5',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  layers:
    'M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83ZM2 12l10 4.6L22 12M2 17l10 4.6L22 17',
  calendar:
    'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  truck:
    'M2 5h12v11H2zM14 9h4l3 3v4h-7zM6.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  rupee: 'M6 3h12M6 8h12M14.5 21 6 13h3a5 5 0 0 0 0-10',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
  phone:
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z',
} as const;

export const roleColor: Record<ChatRole, string> = {
  'Sales Executive': '#B4430F',
  'Site Supervisor': '#0F766E',
  Architect: '#0369A1',
  Client: '#1D4ED8',
  Team: '#6D28D9',
};

/* --------------------------------- Helpers -------------------------------- */

export const timeOf = (at: string) => format(parseISO(at), 'h:mm a');

export function dayLabel(at: string) {
  const d = parseISO(at);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEE, d MMM yyyy');
}

/** Chat-list time: "10:42 AM", "Yesterday" or "24 Nov". */
export function listTime(at: string) {
  const d = parseISO(at);
  if (isToday(d)) return format(d, 'h:mm a');
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'd MMM');
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

export const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** One-line preview of a message for the chat list and reply quotes. */
export function previewOf(m: ChatMessage) {
  if (m.deleted) return 'This message was deleted';
  switch (m.kind) {
    case 'text':
      return m.text;
    case 'photo':
      return m.caption ? `📷 ${m.caption}` : '📷 Photo';
    case 'document':
      return `📄 ${m.name}`;
    case 'voice':
      return `🎤 Voice note (${mmss(m.seconds)})`;
    case 'auto':
      return m.title;
  }
}

/* --------------------------------- Pieces --------------------------------- */

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <View
      className="items-center justify-center rounded-full bg-primary"
      style={{ width: size, height: size }}
    >
      <Text className="font-sora-semibold text-white" style={{ fontSize: size * 0.36 }}>
        {initials(name)}
      </Text>
    </View>
  );
}

export function ProjectAvatar({ projectId, size = 48 }: { projectId: number; size?: number }) {
  return (
    <Image
      source={projectPhoto(projectId)}
      contentFit="cover"
      accessible={false}
      style={{ width: size, height: size, borderRadius: size * 0.32 }}
    />
  );
}

export function Ticks({ delivery }: { delivery?: Delivery }) {
  if (!delivery) return null;
  if (delivery === 'failed')
    return (
      <View accessibilityLabel="Not sent">
        <Icon d={chatIcons.info} color="#DC2626" size={13} />
      </View>
    );
  if (delivery === 'sending') return <Icon d={chatIcons.clock} color={tickGrey} size={12} />;
  const color = delivery === 'read' ? readTick : tickGrey;
  return (
    <View
      className="flex-row"
      accessibilityLabel={
        delivery === 'read' ? 'Read' : delivery === 'delivered' ? 'Delivered' : 'Sent'
      }
    >
      <Icon d={chatIcons.check} color={color} size={13} />
      {delivery === 'sent' ? null : (
        <View style={{ marginLeft: -8 }}>
          <Icon d={chatIcons.check} color={color} size={13} />
        </View>
      )}
    </View>
  );
}

export function DateChip({ label }: { label: string }) {
  const { palette } = useTheme();
  return (
    <View className="my-3 items-center">
      <View
        className="rounded-[8px] px-3 py-1"
        style={{
          backgroundColor: palette.surface,
          shadowColor: '#000',
          shadowOpacity: 0.06,
          shadowRadius: 2,
          shadowOffset: { width: 0, height: 1 },
          elevation: 1,
        }}
      >
        <Text className="font-madefor-medium text-[11px]" style={{ color: palette.textMuted }}>
          {label}
        </Text>
      </View>
    </View>
  );
}

export function WorkingHoursNote({ text }: { text: string }) {
  return (
    <View className="mx-6 mb-2 mt-1 flex-row items-center gap-2 self-center rounded-[10px] bg-[#FFF3C4] px-3.5 py-2">
      <Icon d={chatIcons.clock} color="#7A5B0B" size={14} />
      <Text
        className="flex-shrink font-madefor text-[12px] text-center"
        style={{ color: '#5C4813' }}
      >
        {text}
      </Text>
    </View>
  );
}

/* ----------------------------- Auto CRM updates ---------------------------- */

const autoMeta: Record<AutoKind, { icon: string; tint: string; bg: string }> = {
  stage: { icon: chatIcons.layers, tint: colors.secondary, bg: '#FDE7DC' },
  visit: { icon: chatIcons.calendar, tint: '#4338CA', bg: '#E0E7FF' },
  dispatch: { icon: chatIcons.truck, tint: '#0F766E', bg: '#CCFBF1' },
  payment: { icon: chatIcons.check, tint: '#15803D', bg: '#DCFCE7' },
  complaint: {
    icon: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
    tint: '#B9441A',
    bg: '#FDE9DF',
  },
};

export function AutoUpdateCard({
  message,
  onOpenTracker,
}: {
  message: Extract<ChatMessage, { kind: 'auto' }>;
  onOpenTracker?: () => void;
}) {
  const { palette } = useTheme();
  const meta = autoMeta[message.auto];
  return (
    <View className="my-1.5 items-center px-4">
      <View
        style={{ backgroundColor: palette.surface, borderColor: palette.border }}
        className="w-full max-w-[340px] rounded-[18px] border px-4 py-3"
        accessibilityLabel={`Shambhala update: ${message.title}. ${message.body}`}
      >
        <View className="flex-row items-center gap-2.5">
          <View
            className="h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: meta.bg }}
          >
            <Icon d={meta.icon} color={meta.tint} size={15} />
          </View>
          <View className="flex-1">
            <Text
              className="font-madefor-medium text-[10px] uppercase tracking-[1px]"
              style={{ color: palette.textMuted }}
            >
              Shambhala update
            </Text>
            <Text className="font-sora-semibold text-[14px]" style={{ color: palette.text }}>
              {message.title}
            </Text>
          </View>
          <Text className="font-madefor text-[10px]" style={{ color: palette.textMuted }}>
            {timeOf(message.at)}
          </Text>
        </View>
        <Text className="mt-2 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
          {message.body}
        </Text>
        {onOpenTracker && message.auto !== 'payment' && message.auto !== 'complaint' ? (
          <Pressable
            onPress={onOpenTracker}
            accessibilityRole="link"
            className="mt-2.5 flex-row items-center justify-center gap-1 pt-2.5 active:opacity-60"
            style={{ borderTopWidth: 1, borderTopColor: palette.border }}
          >
            <Text className="font-madefor-semibold text-[13px]" style={{ color: meta.tint }}>
              View in tracker
            </Text>
            <Icon d="m9 18 6-6-6-6" color={meta.tint} size={14} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* --------------------------------- Bubbles -------------------------------- */

function ReplyQuote({
  message,
  thread,
  own,
}: {
  message: ChatMessage;
  thread: ChatThread;
  own: boolean;
}) {
  const { palette } = useTheme();
  const author = memberById(thread, message.senderId);
  return (
    <View
      className={`mb-1.5 overflow-hidden rounded-[8px] border-l-[4px] px-2.5 py-1.5 ${own ? 'bg-black/[0.05]' : 'bg-primary/[0.05]'}`}
      style={{ borderLeftColor: author ? roleColor[author.role] : colors.secondary }}
    >
      <Text
        className="font-madefor-semibold text-[12px]"
        style={{ color: author ? roleColor[author.role] : colors.secondary }}
      >
        {author ? author.name : 'You'}
      </Text>
      <Text numberOfLines={2} className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
        {previewOf(message)}
      </Text>
    </View>
  );
}

const SPEEDS = [1, 1.5, 2] as const;

type VoiceProps = { id: string; seconds: number; own: boolean; sender: string; uri?: string; onLongPress?: () => void };

/** A voice note: real playback when it has a file, simulated for the demo's sample notes. */
function VoiceNote(props: VoiceProps) {
  return props.uri ? (
    <RecordedVoiceNote {...props} uri={props.uri} />
  ) : (
    <SampleVoiceNote {...props} />
  );
}

function RecordedVoiceNote({ id, seconds, own, sender, uri, onLongPress }: VoiceProps & { uri: string }) {
  const voice = useVoicePlayback(uri, seconds);
  return (
    <VoiceNoteView
      id={id}
      own={own}
      sender={sender}
      playing={voice.playing}
      loading={voice.loading}
      started={voice.started}
      position={voice.position}
      duration={voice.duration}
      speed={voice.rate}
      onToggle={voice.toggle}
      onSeek={voice.seek}
      onSpeed={voice.setRate}
      onLongPress={onLongPress}
    />
  );
}

function SampleVoiceNote({ id, seconds, own, sender, onLongPress }: VoiceProps) {
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setElapsed((e) => {
        const next = e + 0.25 * speed;
        if (next >= seconds) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, 250);
    return () => clearInterval(timer);
  }, [playing, seconds, speed]);

  return (
    <VoiceNoteView
      id={id}
      own={own}
      sender={sender}
      playing={playing}
      loading={false}
      started={playing || elapsed > 0}
      position={elapsed}
      duration={seconds}
      speed={speed}
      onToggle={() => setPlaying((p) => !p)}
      onSeek={(f) => setElapsed(f * seconds)}
      onSpeed={setSpeed}
      onLongPress={onLongPress}
    />
  );
}

function VoiceNoteView({
  id,
  own,
  sender,
  playing,
  loading,
  started,
  position,
  duration,
  speed,
  onToggle,
  onSeek,
  onSpeed,
  onLongPress,
}: {
  id: string;
  own: boolean;
  sender: string;
  playing: boolean;
  loading: boolean;
  started: boolean;
  position: number;
  duration: number;
  speed: number;
  onToggle: () => void;
  onSeek: (fraction: number) => void;
  onSpeed: (speed: number) => void;
  onLongPress?: () => void;
}) {
  const { palette, isDark } = useTheme();
  const [width, setWidth] = useState(0);
  const bars = waveformFor(id);
  const played = duration > 0 ? (position / duration) * bars.length : 0;
  const fg = own ? readTick : colors.secondary;
  const dim = isDark ? 'rgba(245,239,234,0.28)' : 'rgba(73,54,48,0.22)';
  const iconColor = isDark ? '#F5EFEA' : chatMuted;
  const seekAt = (x: number) => width > 0 && onSeek(x / width);

  return (
    <View className="flex-row items-center gap-2" style={{ width: 250 }}>
      <Pressable
        onPress={onToggle}
        onLongPress={onLongPress}
        delayLongPress={300}
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Pause voice note' : 'Play voice note'}
        hitSlop={6}
        className="h-9 w-8 items-center justify-center"
      >
        {loading ? (
          <ActivityIndicator size="small" color={iconColor} />
        ) : (
          <Icon d={playing ? chatIcons.pause : chatIcons.play} color={iconColor} size={20} />
        )}
      </Pressable>
      <View className="flex-1">
        <Pressable
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          onPress={(e) => seekAt(e.nativeEvent.locationX)}
          onLongPress={onLongPress}
          delayLongPress={300}
          accessibilityRole="adjustable"
          accessibilityLabel="Voice note position"
          accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(position) }}
          className="h-7 flex-row items-center gap-[2px]"
        >
          {bars.map((h, i) => (
            <View
              key={i}
              className="flex-1 rounded-full"
              style={{ height: 4 + h * 20, backgroundColor: i < played ? fg : dim }}
            />
          ))}
          {started ? (
            <View
              pointerEvents="none"
              className="absolute h-3 w-3 rounded-full"
              style={{
                left: Math.max(0, Math.min(width - 12, (played / bars.length) * width - 6)),
                backgroundColor: fg,
              }}
            />
          ) : null}
        </Pressable>
        <Text style={{ color: palette.textMuted }} className="font-madefor text-[11px]">
          {mmss(started ? position : duration)}
        </Text>
      </View>
      {started ? (
        <Pressable
          onPress={() => onSpeed(SPEEDS[(SPEEDS.indexOf(speed as never) + 1) % SPEEDS.length])}
          onLongPress={onLongPress}
          delayLongPress={300}
          accessibilityRole="button"
          accessibilityLabel={`Playback speed ${speed}x`}
          style={{ backgroundColor: isDark ? 'rgba(245,239,234,0.22)' : 'rgba(73,54,48,0.5)' }}
          className="h-[30px] min-w-[44px] items-center justify-center rounded-full px-2"
        >
          <Text className="font-madefor-bold text-[12px] text-white">{`${speed}×`}</Text>
        </Pressable>
      ) : (
        <View>
          <Avatar name={sender} size={44} />
          <View
            className="absolute -bottom-0.5 -left-1 h-[18px] w-[18px] items-center justify-center rounded-full"
            style={{ backgroundColor: own ? (isDark ? '#3C2A21' : ownBubble) : palette.surface }}
          >
            <Icon d={chatIcons.mic} color={fg} size={12} />
          </View>
        </View>
      )}
    </View>
  );
}

const URL_PART_RE = /(https?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+)/gi;

function splitTrailingPunctuation(raw: string): { url: string; trailing: string } {
  const match = raw.match(/^(.*?)([.,!?;:)\]]+)$/);
  return match ? { url: match[1], trailing: match[2] } : { url: raw, trailing: '' };
}

function toOpenableUrl(raw: string): string {
  const clean = splitTrailingPunctuation(raw).url.trim();
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
}

function firstUrlIn(text: string): string | null {
  const match = text.match(URL_PART_RE);
  return match?.[0] ? toOpenableUrl(match[0]) : null;
}

function openExternalUrl(raw: string) {
  void Linking.openURL(toOpenableUrl(raw)).catch(() => undefined);
}

type LinkMeta = {
  url: string;
  host: string;
  title?: string;
  description?: string;
  image?: string;
};

const linkMetaCache = new Map<string, LinkMeta>();

function decodeHtmlEntities(s: string) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractMeta(html: string, key: string): string | undefined {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i');
  const raw = html.match(re1)?.[1] ?? html.match(re2)?.[1];
  return raw ? decodeHtmlEntities(raw.trim()) : undefined;
}

function isYoutubeHost(host: string) {
  const h = host.toLowerCase();
  return h === 'youtu.be' || h === 'youtube.com' || h.endsWith('.youtube.com');
}

function LinkPreviewCard({ url, own, onLongPress }: { url: string; own: boolean; onLongPress?: () => void }) {
  const { palette, isDark } = useTheme();
  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  })();
  const isYoutube = isYoutubeHost(host);

  const [meta, setMeta] = useState<LinkMeta | null>(() => linkMetaCache.get(url) ?? null);

  useEffect(() => {
    let cancelled = false;
    if (linkMetaCache.has(url)) {
      setMeta(linkMetaCache.get(url)!);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    const load = async () => {
      if (isYoutube) {
        try {
          const res = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
            { signal: controller.signal },
          );
          if (res.ok) {
            const d = (await res.json()) as {
              title?: string;
              author_name?: string;
              thumbnail_url?: string;
            };
            const parsed: LinkMeta = {
              url,
              host: 'youtube.com',
              title: d.title || undefined,
              description: d.author_name || undefined,
              image: d.thumbnail_url || undefined,
            };
            linkMetaCache.set(url, parsed);
            if (!cancelled) setMeta(parsed);
            return;
          }
        } catch {
          // Fall through to HTML fetch
        }
      }

      const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'text/html' } });
      const html = res.ok ? await res.text() : '';
      if (!html) return;
      const snippet = (html.split(/<\/head>/i)[0] ?? html).slice(0, 512_000);
      const title =
        extractMeta(snippet, 'og:title') ??
        extractMeta(snippet, 'twitter:title') ??
        decodeHtmlEntities(snippet.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ?? '');
      const description =
        extractMeta(snippet, 'og:description') ??
        extractMeta(snippet, 'description') ??
        extractMeta(snippet, 'twitter:description');
      const rawImage =
        extractMeta(snippet, 'og:image') ??
        extractMeta(snippet, 'og:image:secure_url') ??
        extractMeta(snippet, 'twitter:image');
      let image: string | undefined;
      if (rawImage) {
        try {
          const resolved = new URL(rawImage, url);
          if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
            image = resolved.toString();
          }
        } catch {
          // Ignore invalid image URL
        }
      }
      const parsed: LinkMeta = { url, host, title: title || undefined, description, image };
      linkMetaCache.set(url, parsed);
      if (!cancelled) setMeta(parsed);
    };

    load()
      .catch(() => {
        const fallback: LinkMeta = { url, host };
        linkMetaCache.set(url, fallback);
        if (!cancelled) setMeta(fallback);
      })
      .finally(() => clearTimeout(timer));

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, host, isYoutube]);

  const title = meta?.title ?? host;
  const subtitle = meta?.description ?? url;

  return (
    <Pressable
      onPress={() => openExternalUrl(url)}
      onLongPress={onLongPress}
      delayLongPress={300}
      accessibilityRole="link"
      accessibilityLabel={`Open ${host}`}
      className="mb-1.5 overflow-hidden rounded-[8px] active:opacity-80"
      style={{
        backgroundColor: isDark
          ? own
            ? 'rgba(255,255,255,0.08)'
            : 'rgba(255,255,255,0.06)'
          : own
            ? 'rgba(0,0,0,0.06)'
            : 'rgba(0,0,0,0.045)',
      }}
    >
      {meta?.image ? (
        <View style={{ width: '100%', height: 140, backgroundColor: '#1E1815' }}>
          <Image source={{ uri: meta.image }} contentFit="cover" style={{ width: '100%', height: '100%' }} />
          {isYoutube ? (
            <View className="absolute inset-0 items-center justify-center bg-black/15">
              <View className="h-11 w-11 items-center justify-center rounded-full bg-black/65 pl-0.5">
                <Icon d={chatIcons.play} color="#FFFFFF" size={20} />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
      <View className="px-2.5 py-2">
        <Text className="font-madefor-semibold text-[13px]" style={{ color: palette.text }} numberOfLines={2}>
          {title}
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }} numberOfLines={2}>
          {subtitle}
        </Text>
        <Text className="mt-0.5 font-madefor text-[11px]" style={{ color: palette.textMuted }} numberOfLines={1}>
          {host}
        </Text>
      </View>
    </Pressable>
  );
}

function renderTextWithMentions(
  segment: string,
  mentionColor: string,
  keyPrefix: string,
) {
  const MENTION_RE = /(^|\s)(@[A-Za-z0-9._-]+(?:\s+[A-Z][A-Za-z0-9._-]*){0,2})/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = MENTION_RE.exec(segment)) !== null) {
    const lead = match[1];
    const mention = match[2];
    const mentionStart = match.index + lead.length;
    if (mentionStart > lastIndex) {
      nodes.push(<Text key={`${keyPrefix}-t-${i}`}>{segment.slice(lastIndex, mentionStart)}</Text>);
    }
    nodes.push(
      <Text key={`${keyPrefix}-m-${i}`} style={{ color: mentionColor, fontWeight: '600' }}>
        {mention}
      </Text>,
    );
    lastIndex = mentionStart + mention.length;
    i += 1;
  }
  if (lastIndex < segment.length) {
    nodes.push(<Text key={`${keyPrefix}-end`}>{segment.slice(lastIndex)}</Text>);
  }
  return nodes.length ? nodes : segment;
}

function LinkedText({
  text,
  className,
  style,
  onLongPress,
}: {
  text: string;
  className: string;
  style?: import('react-native').StyleProp<import('react-native').TextStyle>;
  onLongPress?: () => void;
}) {
  const { isDark } = useTheme();
  const mentionColor = isDark ? '#FF9A68' : colors.secondary;
  const parts = text.split(URL_PART_RE);
  return (
    <Text className={className} style={style}>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (idx % 2 === 1) {
          const { url, trailing } = splitTrailingPunctuation(part);
          return (
            <Text key={idx}>
              <Text
                onPress={() => openExternalUrl(url)}
                onLongPress={onLongPress}
                style={{ color: isDark ? '#FF9A68' : '#7C3F2C', textDecorationLine: 'underline' }}
              >
                {url}
              </Text>
              {trailing}
            </Text>
          );
        }
        return <Text key={idx}>{renderTextWithMentions(part, mentionColor, `p-${idx}`)}</Text>;
      })}
    </Text>
  );
}

export function MessageBubble({
  message,
  thread,
  showAuthor,
  onLongPress,
  onReply,
  onOpenPhoto,
}: {
  message: Exclude<ChatMessage, { kind: 'auto' }>;
  thread: ChatThread;
  /** First message in a run from the same person. */
  showAuthor: boolean;
  onLongPress: () => void;
  onReply: () => void;
  onOpenPhoto: (m: Extract<ChatMessage, { kind: 'photo' }>) => void;
}) {
  const { isDark, palette } = useTheme();
  const own = message.senderId === null;
  const author = memberById(thread, message.senderId);
  const replied = message.replyTo
    ? thread.messages.find((m) => m.id === message.replyTo)
    : undefined;
  const isPhoto = message.kind === 'photo' && !message.deleted;

  const meta = (
    <View
      className={`flex-row items-center justify-end gap-1 ${isPhoto && !message.caption ? 'absolute bottom-2 right-2.5 rounded-full bg-black/35 px-2 py-0.5' : 'mt-1'}`}
    >
      <Text
        className={`font-madefor text-[10px] ${isPhoto && !message.caption ? 'text-white/90' : ''}`}
        style={isPhoto && !message.caption ? undefined : { color: palette.textMuted }}
      >
        {timeOf(message.at)}
      </Text>
      {own ? <Ticks delivery={message.failed ? 'failed' : message.delivery} /> : null}
    </View>
  );

  const reactions = message.deleted ? [] : (message.reactions ?? []);

  return (
    <SwipeToReply onReply={onReply} enabled={!message.deleted}>
      <View
        className={`flex-row px-3 ${own ? 'justify-end' : 'justify-start'} ${showAuthor ? 'mt-2.5' : 'mt-[3px]'} ${reactions.length ? 'mb-3' : ''}`}
      >
        {!own ? (
          <View style={{ width: 30 }} className="mr-1.5 justify-start">
            {showAuthor && author ? <Avatar name={author.name} size={30} /> : null}
          </View>
        ) : null}
        <Pressable
          onLongPress={message.deleted ? undefined : onLongPress}
          delayLongPress={300}
          accessibilityHint={message.deleted ? undefined : 'Long-press for options'}
          className={`max-w-[80%] overflow-hidden rounded-[12px] ${isPhoto ? 'p-1' : 'px-2.5 pb-1.5 pt-1.5'} ${
            showAuthor ? (own ? 'rounded-tr-[3px]' : 'rounded-tl-[3px]') : ''
          }`}
          style={{
            backgroundColor: own ? (isDark ? '#3D241B' : ownBubble) : palette.surface,
            shadowColor: '#000',
            shadowOpacity: 0.06,
            shadowRadius: 1.5,
            shadowOffset: { width: 0, height: 1 },
            elevation: 1,
          }}
        >
          {!own && showAuthor && author ? (
            <Text
              className={`font-madefor-semibold text-[12px] ${isPhoto ? 'px-2 pt-1' : ''}`}
              style={{ color: roleColor[author.role] }}
            >
              {`${author.name} · ${author.role}`}
            </Text>
          ) : null}

          {replied && !message.deleted ? (
            <View className={isPhoto ? 'px-1 pt-1' : ''}>
              <ReplyQuote message={replied} thread={thread} own={own} />
            </View>
          ) : null}

          {message.deleted ? (
            <Text className="font-madefor-italic text-[14px]" style={{ color: palette.textMuted }}>
              🚫 This message was deleted
            </Text>
          ) : message.kind === 'text' ? (
            <View>
              {(() => {
                const url = firstUrlIn(message.text);
                return url ? <LinkPreviewCard url={url} own={own} onLongPress={onLongPress} /> : null;
              })()}
              <LinkedText
                text={message.text}
                className="font-madefor text-[15px] leading-[21px]"
                style={{ color: palette.text }}
                onLongPress={onLongPress}
              />
            </View>
          ) : message.kind === 'photo' ? (
            <Pressable
              onPress={() => onOpenPhoto(message)}
              onLongPress={onLongPress}
              delayLongPress={300}
              accessibilityRole="imagebutton"
              accessibilityLabel={message.isVideo ? 'Open video' : 'Open photo'}
            >
              <View style={{ width: 230, height: 250, borderRadius: 14, overflow: 'hidden', backgroundColor: '#1E1815' }}>
                <Image
                  source={message.image}
                  contentFit="cover"
                  style={{ width: 230, height: 250 }}
                />
                {message.isVideo ? (
                  <View className="absolute inset-0 items-center justify-center bg-black/25">
                    <View className="h-12 w-12 items-center justify-center rounded-full bg-black/60 pl-0.5">
                      <Icon d={chatIcons.play} color="#FFFFFF" size={22} />
                    </View>
                  </View>
                ) : null}
              </View>
              {message.caption ? (
                <View className="px-2 pt-1.5">
                  <LinkedText
                    text={message.caption}
                    className="font-madefor text-[15px]"
                    style={{ color: palette.text }}
                    onLongPress={onLongPress}
                  />
                </View>
              ) : null}
            </Pressable>
          ) : message.kind === 'document' ? (
            <ChatDocumentCard message={message} own={own} onLongPress={onLongPress} />
          ) : (
            <VoiceNote
              id={message.id}
              seconds={message.seconds}
              own={own}
              sender={author?.name ?? 'You'}
              uri={message.fileUrl}
              onLongPress={onLongPress}
            />
          )}

          {isPhoto && !message.caption ? (
            meta
          ) : (
            <View className={isPhoto ? 'px-2 pb-1' : ''}>{meta}</View>
          )}
        </Pressable>
        {reactions.length ? (
          <View
            className={`absolute -bottom-3 flex-row gap-0.5 rounded-full border px-1.5 py-0.5 ${own ? 'right-5' : 'left-[50px]'}`}
            style={{ backgroundColor: palette.surface, borderColor: palette.border }}
            accessibilityLabel={`Reactions: ${reactions.map((x) => x.emoji).join(' ')}`}
          >
            {reactions.map((x) => (
              <Text key={x.emoji} className="text-[13px]">
                {x.emoji}
                {x.count > 1 ? (
                  <Text className="font-madefor text-[11px]" style={{ color: palette.textMuted }}>
                    {` ${x.count}`}
                  </Text>
                ) : null}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </SwipeToReply>
  );
}

export type PhotoMsg = Extract<ChatMessage, { kind: 'photo' }>;

function MediaTile({
  item,
  width,
  height,
  extraCount,
  onPress,
}: {
  item: PhotoMsg;
  width: number;
  height: number;
  extraCount?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="imagebutton"
      accessibilityLabel={item.isVideo ? 'Open video' : 'Open photo'}
      style={{ width, height, borderRadius: 10, overflow: 'hidden', backgroundColor: '#1E1815' }}
    >
      <Image source={item.image} contentFit="cover" style={{ width, height }} />
      {item.isVideo && !extraCount ? (
        <View className="absolute inset-0 items-center justify-center bg-black/25">
          <View className="h-10 w-10 items-center justify-center rounded-full bg-black/60 pl-0.5">
            <Icon d={chatIcons.play} color="#FFFFFF" size={18} />
          </View>
        </View>
      ) : null}
      {extraCount ? (
        <View className="absolute inset-0 items-center justify-center bg-black/55">
          <Text className="font-madefor-bold text-[22px] text-white">{`+${extraCount}`}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** WhatsApp-style grouped media album bubble (2, 3, or 4+ photos/videos). */
export function MediaAlbumBubble({
  messages,
  thread,
  showAuthor,
  onLongPress,
  onReply,
  onOpenItem,
}: {
  messages: PhotoMsg[];
  thread: ChatThread;
  showAuthor: boolean;
  onLongPress: (m: PhotoMsg) => void;
  onReply: () => void;
  onOpenItem: (index: number) => void;
}) {
  const { isDark, palette } = useTheme();
  const first = messages[0];
  const last = messages[messages.length - 1];
  const own = first.senderId === null;
  const author = memberById(thread, first.senderId);
  const visible = messages.slice(0, 4);
  const extra = messages.length > 4 ? messages.length - 4 : 0;

  return (
    <SwipeToReply onReply={onReply} enabled>
      <View className={`flex-row px-3 ${own ? 'justify-end' : 'justify-start'} ${showAuthor ? 'mt-2.5' : 'mt-[3px]'}`}>
        {!own ? (
          <View style={{ width: 30 }} className="mr-1.5 justify-start">
            {showAuthor && author ? <Avatar name={author.name} size={30} /> : null}
          </View>
        ) : null}
        <Pressable
          onLongPress={() => onLongPress(last)}
          delayLongPress={300}
          className={`overflow-hidden rounded-[12px] p-1 ${showAuthor ? (own ? 'rounded-tr-[3px]' : 'rounded-tl-[3px]') : ''}`}
          style={{
            backgroundColor: own ? (isDark ? '#3D241B' : ownBubble) : palette.surface,
            shadowColor: '#000',
            shadowOpacity: 0.06,
            shadowRadius: 1.5,
            shadowOffset: { width: 0, height: 1 },
            elevation: 1,
          }}
        >
          {!own && showAuthor && author ? (
            <Text className="px-2 pt-1 pb-1 font-madefor-semibold text-[12px]" style={{ color: roleColor[author.role] }}>
              {`${author.name} · ${author.role}`}
            </Text>
          ) : null}

          {messages.length === 2 ? (
            <View className="flex-row gap-[3px]">
              <MediaTile item={visible[0]} width={120} height={170} onPress={() => onOpenItem(0)} />
              <MediaTile item={visible[1]} width={120} height={170} onPress={() => onOpenItem(1)} />
            </View>
          ) : messages.length === 3 ? (
            <View className="flex-row gap-[3px]">
              <MediaTile item={visible[0]} width={120} height={183} onPress={() => onOpenItem(0)} />
              <View className="gap-[3px]">
                <MediaTile item={visible[1]} width={120} height={90} onPress={() => onOpenItem(1)} />
                <MediaTile item={visible[2]} width={120} height={90} onPress={() => onOpenItem(2)} />
              </View>
            </View>
          ) : (
            <View className="gap-[3px]">
              <View className="flex-row gap-[3px]">
                <MediaTile item={visible[0]} width={120} height={120} onPress={() => onOpenItem(0)} />
                <MediaTile item={visible[1]} width={120} height={120} onPress={() => onOpenItem(1)} />
              </View>
              <View className="flex-row gap-[3px]">
                <MediaTile item={visible[2]} width={120} height={120} onPress={() => onOpenItem(2)} />
                <MediaTile
                  item={visible[3]}
                  width={120}
                  height={120}
                  extraCount={extra}
                  onPress={() => onOpenItem(3)}
                />
              </View>
            </View>
          )}

          <View className="absolute bottom-2 right-2.5 flex-row items-center gap-1 rounded-full bg-black/45 px-2 py-0.5">
            <Text className="font-madefor text-[10px] text-white/95">{timeOf(last.at)}</Text>
            {own ? <Ticks delivery={last.failed ? 'failed' : last.delivery} /> : null}
          </View>
        </Pressable>
      </View>
    </SwipeToReply>
  );
}

/* ----------------------------- Swipe to reply ----------------------------- */

const REPLY_AT = 64;

const tick = () =>
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);

/** Drag a message right to reply, as in WhatsApp. */
function SwipeToReply({
  children,
  onReply,
  enabled = true,
}: PropsWithChildren<{ onReply: () => void; enabled?: boolean }>) {
  const x = useSharedValue(0);
  const armed = useSharedValue(false);

  const pan = usePanGesture({
    enabled,
    activeOffsetX: [-1000, 16],
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      'worklet';
      const t = Math.max(0, Math.min(e.translationX, 110));
      x.value = t;
      if (t > REPLY_AT && !armed.value) {
        armed.value = true;
        scheduleOnRN(tick);
      } else if (t < REPLY_AT - 10 && armed.value) {
        armed.value = false;
      }
    },
    onDeactivate: () => {
      'worklet';
      if (armed.value) scheduleOnRN(onReply);
    },
    onFinalize: () => {
      'worklet';
      x.value = withSpring(0, { damping: 18, stiffness: 220 });
      armed.value = false;
    },
  });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const iconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [12, REPLY_AT], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(x.value, [12, REPLY_AT], [0.5, 1], Extrapolation.CLAMP) }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View>
        <Reanimated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: 14,
              top: 0,
              bottom: 0,
              justifyContent: 'center',
            },
            iconStyle,
          ]}
        >
          <View className="h-8 w-8 items-center justify-center rounded-full bg-white/90">
            <Icon d={chatIcons.reply} color={chatMuted} size={16} />
          </View>
        </Reanimated.View>
        <Reanimated.View style={rowStyle}>{children}</Reanimated.View>
      </View>
    </GestureDetector>
  );
}

/* ------------------------------- Wallpaper -------------------------------- */

export function ChatWallpaper() {
  const { isDark } = useTheme();
  return (
    <FurnitureWallpaper
      color={isDark ? '#F5EFEA' : '#493630'}
      opacity={isDark ? 0.06 : 0.085}
    />
  );
}

/* ---------------------------- Unread / scroll ---------------------------- */

export function UnreadDivider({ count }: { count: number }) {
  const { isDark, palette } = useTheme();
  return (
    <View
      className="my-2.5 items-center py-1.5"
      style={{ backgroundColor: isDark ? 'rgba(36,28,24,0.85)' : 'rgba(255,255,255,0.7)' }}
    >
      <Text
        className="font-madefor-semibold text-[12px] uppercase tracking-[0.5px]"
        style={{ color: palette.textMuted }}
      >
        {`${count} unread message${count === 1 ? '' : 's'}`}
      </Text>
    </View>
  );
}

export function ScrollDownButton({ count, onPress }: { count: number; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={count ? `Scroll to latest, ${count} new` : 'Scroll to latest'}
      className="h-11 w-11 items-center justify-center rounded-full active:opacity-80"
      style={{
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        elevation: 4,
      }}
    >
      <Icon d="m6 9 6 6 6-6" color={palette.primary} size={22} />
      {count ? (
        <View
          className="absolute -top-1.5 -right-1 h-5 min-w-5 items-center justify-center rounded-full px-1"
          style={{ backgroundColor: colors.secondary }}
        >
          <Text className="font-madefor-bold text-[11px] text-white">{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/* -------------------------------- Reactions ------------------------------- */

export const REACTIONS = ['👍', '❤️', '😂', '😮', '🙏', '🔥'] as const;

export function ReactionBar({
  selected,
  onPick,
}: {
  selected?: string;
  onPick: (emoji: string) => void;
}) {
  const { palette } = useTheme();
  return (
    <View style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }} className="mb-3 flex-row items-center justify-between rounded-full px-3 py-2">
      {REACTIONS.map((e) => (
        <Pressable
          key={e}
          onPress={() => onPick(e)}
          accessibilityRole="button"
          accessibilityLabel={`React with ${e}`}
          accessibilityState={{ selected: selected === e }}
          style={selected === e ? { backgroundColor: palette.surfaceMuted } : undefined}
          className="h-11 w-11 items-center justify-center rounded-full"
        >
          <Text className="text-[26px]">{e}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/* --------------------------------- Lists ---------------------------------- */

/** Overlapping member avatars with online dots. */
export function FacePile({ members }: { members: ChatMember[] }) {
  return (
    <View className="flex-row">
      {members.map((m, i) => (
        <View key={m.id} style={{ marginLeft: i ? -6 : 0 }}>
          <View className="rounded-full border-[1.5px] border-white">
            <Avatar name={m.name} size={20} />
          </View>
          {m.online ? (
            <View className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-emerald-500" />
          ) : null}
        </View>
      ))}
    </View>
  );
}

/* ------------------------------ Typing bubble ----------------------------- */

export function TypingBubble({ member }: { member: ChatMember }) {
  const { palette } = useTheme();
  const [dots] = useState(() => [0, 1, 2].map(() => new Animated.Value(0.3)));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.stagger(
        160,
        dots.map((d) =>
          Animated.sequence([
            Animated.timing(d, {
              toValue: 1,
              duration: 280,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(d, {
              toValue: 0.3,
              duration: 280,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [dots]);

  return (
    <View className="mt-2 flex-row items-end px-3" accessibilityLabel={`${member.name} is typing`}>
      <View className="mr-1.5">
        <Avatar name={member.name} size={30} />
      </View>
      <View style={{ backgroundColor: palette.surface }} className="flex-row gap-1 rounded-[12px] rounded-tl-[3px] px-4 py-3.5">
        {dots.map((d, i) => (
          <Animated.View
            key={i}
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: palette.textMuted,
              opacity: d,
            }}
          />
        ))}
      </View>
    </View>
  );
}

/* --------------------------------- Sheets --------------------------------- */

export function BottomSheet({
  visible,
  onClose,
  children,
}: PropsWithChildren<{ visible: boolean; onClose: () => void }>) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View className="flex-1 justify-end">
        <Reanimated.View entering={FadeIn.duration(180)} className="absolute inset-0">
          <Pressable
            className="flex-1"
            style={{ backgroundColor: 'rgba(36,27,23,0.45)' }}
            onPress={onClose}
            accessibilityLabel="Close"
          />
        </Reanimated.View>
        <Reanimated.View
          entering={FadeInDown.duration(220)}
          className="rounded-t-[28px] px-5 pt-3"
          style={{
            backgroundColor: palette.background,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
          }}
        >
          <View style={{ backgroundColor: palette.border }} className="mb-4 h-1.5 w-11 self-center rounded-full" />
          {children}
        </Reanimated.View>
      </View>
    </Modal>
  );
}

export function SheetAction({
  icon,
  label,
  onPress,
  danger = false,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}
      className="mb-2 flex-row items-center gap-3.5 rounded-[18px] px-4 py-3.5 active:opacity-80"
    >
      <Icon d={icon} color={danger ? '#DC2626' : palette.primary} size={20} />
      <Text
        className="font-madefor-semibold text-[15px]"
        style={{ color: danger ? '#DC2626' : palette.primary }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function AttachOption({
  icon,
  label,
  tint,
  onPress,
}: {
  icon: string;
  label: string;
  tint: string;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-1 items-center gap-2 active:opacity-70"
    >
      <View
        className="h-14 w-14 items-center justify-center rounded-full"
        style={{ backgroundColor: tint }}
      >
        <Icon d={icon} color="#FFFFFF" size={24} />
      </View>
      <Text style={{ color: palette.text }} className="font-madefor-medium text-[13px]">{label}</Text>
    </Pressable>
  );
}

function ChatDocumentCard({
  message,
  own,
  onLongPress,
}: {
  message: Extract<ChatMessage, { kind: 'document' }>;
  own: boolean;
  onLongPress?: () => void;
}) {
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={message.fileUrl ? () => setOpen(true) : undefined}
        onLongPress={onLongPress}
        delayLongPress={300}
        accessibilityRole={message.fileUrl ? 'button' : undefined}
        accessibilityLabel={`Open ${message.name}`}
        className={`flex-row items-center gap-3 rounded-[10px] px-2.5 py-2.5 ${own ? 'bg-black/[0.05]' : 'bg-primary/[0.05]'}`}
        style={{ width: 230 }}
      >
        <View
          className="h-10 w-9 items-center justify-center rounded-md"
          style={{ backgroundColor: '#E5484D' }}
        >
          <Text className="font-sora-bold text-[9px] text-white">DOC</Text>
        </View>
        <View className="flex-1">
          <Text numberOfLines={1} className="font-madefor-semibold text-[14px]" style={{ color: palette.text }}>
            {message.name}
          </Text>
          <Text className="font-madefor text-[11px]" style={{ color: palette.textMuted }}>
            {[message.pages ? `${message.pages} pages` : null, message.size]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </Pressable>
      {message.fileUrl ? (
        <UniversalDocumentViewer
          visible={open}
          file={{
            name: message.name,
            url: message.fileUrl,
            size: message.size,
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

export type PhotoViewerSource =
  | ChatMessage
  | { items: PhotoMsg[]; index: number }
  | null;

const photoUriOf = (photo: PhotoMsg) =>
  typeof photo.image === 'object' && 'uri' in photo.image
    ? photo.image.uri
    : typeof photo.image === 'string'
      ? photo.image
      : null;

export function PhotoViewer({
  source,
  onClose,
}: {
  source: PhotoViewerSource;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const album = source && 'items' in source ? source : null;
  const single = source && !('items' in source) && source.kind === 'photo' ? source : null;
  const selected = album ? album.items[album.index] : single;
  const selectedUri = selected ? photoUriOf(selected) : null;

  if (selected?.isVideo && selectedUri) {
    const html = `<!DOCTYPE html><html><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh;"><video src="${selectedUri.replace(/"/g, '&quot;')}" controls autoplay playsinline style="max-width:100%;max-height:100%;width:100%;"></video></body></html>`;
    return (
      <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
        <View className="flex-1 bg-black">
          <WebView source={{ html }} allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} style={{ flex: 1, backgroundColor: '#000' }} />
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close video"
            className="absolute right-4 h-10 w-10 items-center justify-center rounded-full bg-black/60"
            style={{ top: Math.max(insets.top, 16) + 8 }}
          >
            <Icon d={chatIcons.close} color="#FFFFFF" size={20} />
          </Pressable>
        </View>
      </Modal>
    );
  }

  const imageItems = album
    ? album.items.filter((m) => !m.isVideo)
    : single && !single.isVideo
      ? [single]
      : [];
  const images = imageItems
    .map((m) => {
      const uri = photoUriOf(m);
      return uri ? { uri, caption: m.caption } : null;
    })
    .filter((x): x is { uri: string; caption: string | undefined } => Boolean(x));
  const initialIndex = selected ? Math.max(0, imageItems.findIndex((m) => m.id === selected.id)) : 0;

  return (
    <UniversalImageViewer
      visible={Boolean(images.length)}
      images={images}
      initialIndex={initialIndex}
      onClose={onClose}
    />
  );
}

/* -------------------------------- Composer -------------------------------- */

/** Slide this far left while holding the mic to throw the recording away. */
const CANCEL_AT = 110;
/** Slide this far up to lock recording (hands-free, send with the button). */
const LOCK_AT = 80;
/** A press shorter than this is a tap: show how to record instead. */
const TAP_MS = 450;

export function Composer({
  replyingTo,
  thread,
  onCancelReply,
  onSendText,
  onSendVoice,
  onAttach,
  onCamera,
  onTyping,
}: {
  replyingTo: ChatMessage | null;
  thread: ChatThread;
  onCancelReply: () => void;
  onSendText: (text: string) => void;
  onSendVoice: (recording: VoiceRecording) => void;
  onAttach: () => void;
  onCamera: () => void;
  onTyping?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { isDark, palette } = useTheme();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [text, setText] = useState('');

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const [locked, setLocked] = useState(false);
  const [hint, setHint] = useState(false);
  const [pulse] = useState(() => new Animated.Value(1));
  const [drag] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const holding = useRef(false);
  const lockedRef = useRef(false);
  const pressedAt = useRef(0);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const deliver = useCallback(
    (rec: VoiceRecording | null) => {
      lockedRef.current = false;
      setLocked(false);
      if (!rec) return;
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onSendVoice(rec);
    },
    [onSendVoice],
  );
  const voice = useVoiceRecorder(deliver);
  const isRecording = voice.phase !== 'idle';

  useEffect(() => {
    if (!isRecording) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.3, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isRecording, pulse]);

  useEffect(
    () => () => {
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [],
  );

  const resetDrag = () =>
    Animated.spring(drag, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();

  const showHint = () => {
    setHint(true);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(false), 2200);
  };

  const discard = () => {
    holding.current = false;
    lockedRef.current = false;
    setLocked(false);
    resetDrag();
    void voice.cancel();
  };

  // Hold the mic to record; release to send, slide left to cancel, slide up to lock.
  const hold = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: () => {
      holding.current = true;
      lockedRef.current = false;
      pressedAt.current = Date.now();
      setHint(false);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      void voice.start().then((ok) => {
        if (!ok) holding.current = false;
      });
    },
    onUpdate: (e) => {
      if (!holding.current || lockedRef.current) return;
      const x = Math.min(0, e.translationX);
      const y = Math.min(0, e.translationY);
      drag.setValue({ x, y });
      if (-x > CANCEL_AT) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        discard();
      } else if (-y > LOCK_AT) {
        lockedRef.current = true;
        setLocked(true);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        resetDrag();
      }
    },
    onFinalize: () => {
      if (!holding.current) return;
      holding.current = false;
      if (lockedRef.current) return;
      resetDrag();
      if (Date.now() - pressedAt.current < TAP_MS) {
        void voice.cancel();
        showHint();
        return;
      }
      void voice.stop().then(deliver);
    },
  });

  const author = replyingTo ? memberById(thread, replyingTo.senderId) : null;
  const canSend = text.trim().length > 0;
  const holdingMic = isRecording && !locked;
  const mentionMatch = !isRecording ? text.match(/(?:^|\s)@([^\s@]*)$/) : null;
  const mentionQuery = mentionMatch ? mentionMatch[1].toLowerCase() : null;
  const mentionCandidates =
    mentionQuery !== null
      ? thread.members.filter((m) => m.name.toLowerCase().includes(mentionQuery))
      : [];
  const pickMention = (member: ChatMember) => {
    setText((prev) => prev.replace(/@[^\s@]*$/, `@${member.name} `));
    void Haptics.selectionAsync().catch(() => undefined);
  };
  const cancelOpacity = drag.x.interpolate({
    inputRange: [-CANCEL_AT, 0],
    outputRange: [0.2, 1],
    extrapolate: 'clamp',
  });

  return (
    <Glass
      fallback={isDark ? palette.background : chatCanvas}
      style={{
        paddingBottom: keyboardOpen
          ? 8
          : Math.max(insets.bottom, 8) + (Platform.OS === 'android' && insets.bottom > 0 ? 4 : 0),
        paddingTop: 6,
        paddingHorizontal: 8,
      }}
    >
      {mentionCandidates.length > 0 ? (
        <View
          style={{
            backgroundColor: palette.surface,
            borderWidth: 1,
            borderColor: palette.border,
            maxHeight: 144,
          }}
          className="mb-1.5 overflow-hidden rounded-[14px]"
        >
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {mentionCandidates.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => pickMention(m)}
                accessibilityRole="button"
                accessibilityLabel={`Mention ${m.name}`}
                className="flex-row items-center gap-2 px-3 py-2 active:opacity-65"
              >
                <Avatar name={m.name} size={22} />
                <Text numberOfLines={1} style={{ color: palette.text }} className="flex-1 font-madefor-medium text-[13px]">
                  {m.name}
                </Text>
                <Text className="font-madefor text-[11px]" style={{ color: palette.textMuted }}>
                  {m.role}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {hint ? (
        <View className="mb-1.5 self-end rounded-[12px] bg-primary px-3 py-2">
          <Text className="font-madefor-medium text-[13px] text-white">
            Hold to record, release to send
          </Text>
        </View>
      ) : null}
      <View className="flex-row items-end gap-1.5">
        <View
          className="flex-1 overflow-hidden rounded-[24px]"
          style={{ backgroundColor: palette.surface }}
        >
          {replyingTo ? (
            <View
              className="mx-1.5 mt-1.5 flex-row items-center gap-2 rounded-[14px] border-l-[4px] bg-primary/[0.05] px-3 py-2"
              style={{ borderLeftColor: author ? roleColor[author.role] : colors.secondary }}
            >
              <View className="flex-1">
                <Text
                  className="font-madefor-semibold text-[12px]"
                  style={{ color: author ? roleColor[author.role] : colors.secondary }}
                >
                  {author ? author.name : 'You'}
                </Text>
                <Text numberOfLines={1} className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                  {previewOf(replyingTo)}
                </Text>
              </View>
              <Pressable
                onPress={onCancelReply}
                accessibilityRole="button"
                accessibilityLabel="Cancel reply"
                hitSlop={8}
              >
                <Icon d={chatIcons.close} color={chatMuted} size={18} />
              </Pressable>
            </View>
          ) : null}

          {isRecording ? (
            <View className="min-h-12 flex-row items-center gap-3 px-3">
              {locked ? (
                <Pressable
                  onPress={discard}
                  accessibilityRole="button"
                  accessibilityLabel="Discard recording"
                  hitSlop={8}
                >
                  <Icon d={chatIcons.trash} color="#DC2626" size={20} />
                </Pressable>
              ) : null}
              <Animated.View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: '#EF4444',
                  opacity: pulse,
                }}
              />
              <Text className="font-madefor-medium text-[15px]" style={{ color: palette.text }}>
                {mmss(voice.seconds)}
              </Text>
              {locked ? (
                <LiveWaveform levels={voice.levels} />
              ) : (
                <Animated.View
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2,
                    opacity: cancelOpacity,
                    transform: [{ translateX: drag.x }],
                  }}
                >
                  <Icon d={chatIcons.chevronLeft} color={chatMuted} size={16} />
                  <Text className="font-madefor text-[14px]" style={{ color: chatMuted }}>
                    Slide to cancel
                  </Text>
                </Animated.View>
              )}
            </View>
          ) : (
            <View className="min-h-12 flex-row items-end pl-4 pr-1.5">
              <TextInput
                value={text}
                onChangeText={(t) => {
                  setText(t);
                  if (t.trim()) onTyping?.();
                }}
                placeholder="Message"
                placeholderTextColor={palette.textMuted}
                multiline
                maxLength={2000}
                style={{ color: palette.text }}
                className="max-h-32 flex-1 py-3 font-madefor text-[16px]"
                accessibilityLabel="Message"
              />
              <Pressable
                onPress={onAttach}
                accessibilityRole="button"
                accessibilityLabel="Attach"
                hitSlop={6}
                className="h-12 w-10 items-center justify-center"
              >
                <Icon d={chatIcons.clip} color={chatMuted} size={21} />
              </Pressable>
              {canSend ? null : (
                <Pressable
                  onPress={onCamera}
                  accessibilityRole="button"
                  accessibilityLabel="Camera"
                  hitSlop={6}
                  className="h-12 w-10 items-center justify-center"
                >
                  <Icon d={chatIcons.camera} color={chatMuted} size={21} />
                </Pressable>
              )}
            </View>
          )}
        </View>

        {holdingMic ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 4,
              bottom: 64,
              width: 40,
              paddingVertical: 10,
              borderRadius: 20,
              alignItems: 'center',
              gap: 6,
              backgroundColor: '#FFFFFF',
              transform: [{ translateY: Animated.multiply(drag.y, 0.5) }],
              shadowColor: '#000',
              shadowOpacity: 0.12,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            }}
          >
            <Icon d={chatIcons.lock} color={chatMuted} size={18} />
            <Icon d={chatIcons.chevronUp} color={chatMuted} size={16} />
          </Animated.View>
        ) : null}

        {canSend || locked ? (
          <Pressable
            onPress={() => {
              if (locked) {
                void voice.stop().then(deliver);
              } else {
                onSendText(text.trim());
                setText('');
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={locked ? 'Send voice note' : 'Send message'}
            className="h-12 w-12 items-center justify-center rounded-full active:opacity-80"
            style={{ backgroundColor: colors.secondary }}
          >
            <Icon d={chatIcons.send} color="#FFFFFF" size={20} />
          </Pressable>
        ) : (
          <GestureDetector gesture={hold}>
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel="Record voice note"
              accessibilityHint="Hold to record, release to send"
              className="h-12 w-12 items-center justify-center rounded-full"
              style={{
                backgroundColor: colors.secondary,
                transform: [{ scale: holdingMic ? 1.3 : 1 }],
              }}
            >
              <Icon d={chatIcons.mic} color="#FFFFFF" size={20} />
            </View>
          </GestureDetector>
        )}
      </View>
    </Glass>
  );
}

/** Microphone level over the last few seconds, newest on the right. */
function LiveWaveform({ levels }: { levels: number[] }) {
  const { palette } = useTheme();
  return (
    <View className="h-7 flex-1 flex-row items-center justify-end gap-[2px] overflow-hidden">
      {levels.map((l, i) => (
        <View
          key={i}
          className="w-[3px] rounded-full"
          style={{ height: 3 + l * 22, backgroundColor: palette.textMuted }}
        />
      ))}
    </View>
  );
}
