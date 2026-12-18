import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { type PropsWithChildren, type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { body, Card, muted, PhotoBackdrop } from '@/components/dashboard';
import { formatDateTime, formatDay } from '@/components/project-tracker';
import { cardShadow, Icon, icons } from '@/components/project-ui';
import { dashboardImages } from '@/constants/dashboard-images';
import { UniversalDocumentViewer } from '@/components/file-viewer/UniversalDocumentViewer';
import { UniversalImageViewer } from '@/components/file-viewer/UniversalImageViewer';
import { colors } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import {
  complaintError,
  isOpen,
  journeyOf,
  pendingAction,
  statusLabel,
  statusMeta,
  toneColors,
  upiLink,
} from '@/lib/complaints';
import type {
  ClientComplaint,
  ComplaintCharge,
  ComplaintFile,
  ComplaintMedia,
  UpiPayee,
} from '@/lib/complaints-mock';
import { formatINR } from '@/lib/projects-api';

// Complaint building blocks for the client app: status, journey, and the cards
// on the complaint screen. Only client-facing information appears here.

export const cIcons = {
  alert:
    'M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
  wrench:
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  plus: 'M12 5v14M5 12h14',
  camera:
    'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  image: 'M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6M15.5 8.5h.01',
  play: 'M7 4v16l13-8z',
  calendar:
    'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  check: 'M20 6 9 17l-5-5',
  close: 'M18 6 6 18M6 6l12 12',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
  rupee: 'M6 3h12M6 8h12M14.5 21 6 13h3a5 5 0 0 0 0-10',
  copy: 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h4',
  lightbulb: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z',
  star: 'M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  hourglass: 'M6 2h12M6 22h12M7 2v4l5 6-5 6v4M17 2v4l-5 6 5 6v4',
} as const;

/**
 * Runs a request from a button: shows it busy, and explains a failure. Resolves
 * true when it worked.
 */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      return true;
    } catch (error) {
      Alert.alert('Couldn’t complete that', complaintError(error));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return [busy, run] as const;
}

/* --------------------------------- Status --------------------------------- */

export function StatusBadge({
  complaint,
  large = false,
}: {
  complaint: ClientComplaint;
  large?: boolean;
}) {
  const meta = statusMeta[complaint.status];
  const tone = toneColors[meta.tone];
  const label = statusLabel(complaint);
  return (
    <View
      className={`flex-row items-center gap-1.5 self-start rounded-full ${large ? 'px-3 py-1.5' : 'px-2.5 py-1'}`}
      style={{ backgroundColor: tone.bg }}
      accessibilityLabel={`Status: ${label}`}
    >
      <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tone.dot }} />
      <Text
        className={`font-madefor-semibold ${large ? 'text-[13px]' : 'text-[12px]'}`}
        style={{ color: tone.fg }}
      >
        {label}
      </Text>
    </View>
  );
}

/* ---------------------------------- Home ---------------------------------- */

/** Home card: raise a complaint, or follow the open ones. */
export function ComplaintsHomeCard({
  complaints,
  onOpen,
  onRaise,
}: {
  complaints: ClientComplaint[];
  onOpen: () => void;
  onRaise: () => void;
}) {
  const { palette } = useTheme();
  const open = complaints.filter(isOpen);
  const needsAction = open.filter((c) => pendingAction(c)).length;

  return (
    <Pressable
      onPress={open.length ? onOpen : onRaise}
      accessibilityRole="button"
      accessibilityLabel={open.length ? 'My complaints' : 'Raise a complaint'}
      style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
      className="overflow-hidden rounded-[24px] border active:opacity-90"
    >
      <View className="flex-row items-center gap-3.5 p-5">
        <View className="h-12 w-12 items-center justify-center rounded-[16px] bg-secondary/10">
          <Icon d={cIcons.wrench} color={colors.secondary} size={22} />
        </View>
        <View className="flex-1">
          <Text className="font-sora-semibold text-[16px]" style={{ color: palette.text }}>
            {open.length ? 'Your complaints' : 'Need help with something?'}
          </Text>
          <Text
            className="mt-0.5 font-madefor text-[13px] leading-[18px]"
            style={{ color: palette.textMuted }}
          >
            {open.length
              ? `${open.length} open${needsAction ? ` · ${needsAction} need${needsAction === 1 ? 's' : ''} your action` : ''}`
              : 'Raise a complaint and track it till it’s resolved.'}
          </Text>
        </View>
        <Icon d={icons.chevronRight} color={palette.textMuted} size={18} />
      </View>
      {open.length ? (
        <View className="flex-row" style={{ borderTopWidth: 1, borderTopColor: palette.border }}>
          <Pressable
            onPress={onOpen}
            accessibilityRole="button"
            className="flex-1 items-center py-3.5 active:opacity-70"
          >
            <Text className="font-madefor-semibold text-[13px]" style={{ color: palette.text }}>
              View all
            </Text>
          </Pressable>
          <View className="w-px" style={{ backgroundColor: palette.border }} />
          <Pressable
            onPress={onRaise}
            accessibilityRole="button"
            className="flex-1 flex-row items-center justify-center gap-1.5 py-3.5 active:opacity-70"
          >
            <Icon d={cIcons.plus} color={colors.secondary} size={16} />
            <Text className="font-madefor-semibold text-[13px] text-secondary">Raise new</Text>
          </Pressable>
        </View>
      ) : null}
    </Pressable>
  );
}

/* ---------------------------------- List ---------------------------------- */

export function ComplaintCard({
  complaint,
  onPress,
}: {
  complaint: ClientComplaint;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const action = pendingAction(complaint);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${complaint.code}, ${complaint.category}, ${statusLabel(complaint)}`}
      style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
      className="mb-3 overflow-hidden rounded-[22px] border active:opacity-90"
    >
      <View className="p-4">
        <View className="flex-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text
              className="font-madefor-semibold text-[12px] tracking-[0.5px]"
              style={{ color: palette.textMuted }}
            >
              {complaint.code}
            </Text>
            <Text className="font-madefor text-[11px]" style={{ color: palette.textMuted }}>
              {formatDay(complaint.updated_at)}
            </Text>
          </View>
          <Text numberOfLines={1} className="mt-0.5 font-sora-semibold text-[15px]" style={{ color: palette.text }}>
            {complaint.category}
          </Text>
          <Text
            numberOfLines={1}
            className="mt-0.5 font-madefor text-[13px]"
            style={{ color: palette.textMuted }}
          >
            {[complaint.product, complaint.project_name].filter(Boolean).join(' · ')}
          </Text>
          <View className="mt-2">
            <StatusBadge complaint={complaint} />
          </View>
        </View>
      </View>
      {action ? (
        <View className="flex-row items-center gap-2 bg-secondary/10 px-4 py-2.5">
          <View className="h-1.5 w-1.5 rounded-full bg-secondary" />
          <Text className="flex-1 font-madefor-semibold text-[13px] text-secondary">{action}</Text>
          <Icon d={icons.chevronRight} color={colors.secondary} size={16} />
        </View>
      ) : null}
    </Pressable>
  );
}

/* --------------------------------- Detail --------------------------------- */

/** Dark header card on the complaint screen. */
export function ComplaintHero({ complaint }: { complaint: ClientComplaint }) {
  const cover =
    complaint.media.find((m) => m.kind === 'photo')?.source ?? dashboardImages.livingDusk;
  return (
    <View className="overflow-hidden rounded-[28px] bg-primary px-5 pb-5 pt-5">
      <PhotoBackdrop source={cover} />
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text
          numberOfLines={1}
          className="flex-shrink font-madefor-semibold text-[12px] uppercase tracking-[1.2px] text-white/70"
        >
          {complaint.code}
        </Text>
        <View className="self-start rounded-full bg-white/95 px-0.5">
          <StatusBadge complaint={complaint} />
        </View>
      </View>
      <Text className="mt-10 font-sora-semibold text-[22px] leading-[28px] tracking-[-0.5px] text-white">
        {complaint.category}
      </Text>
      <Text className="mt-1 font-madefor text-[13px] text-white/75">
        {[complaint.product, complaint.component].filter(Boolean).join(' · ') ||
          complaint.project_name}
      </Text>
      <View className="mt-4 flex-row border-t border-white/15 pt-3.5">
        <HeroStat label="Raised on" value={formatDay(complaint.raised_at) ?? ''} />
        <HeroStat label="Project" value={complaint.lead_code} />
      </View>
    </View>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1">
      <Text className="font-madefor text-[11px] text-white/60">{label}</Text>
      <Text numberOfLines={1} className="mt-0.5 font-sora-medium text-[14px] text-white">
        {value}
      </Text>
    </View>
  );
}

/** A highlighted card for something the client must do. */
export function ActionCard({
  title,
  subtitle,
  icon,
  children,
}: PropsWithChildren<{ title: string; subtitle?: string; icon: string }>) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        cardShadow,
        {
          backgroundColor: palette.surface,
          borderWidth: 1.5,
          borderColor: 'rgba(226,88,39,0.4)',
        },
      ]}
      className="overflow-hidden rounded-[24px]"
    >
      <View className="flex-row items-center gap-3 bg-secondary/10 px-5 py-3.5">
        <View className="h-9 w-9 items-center justify-center rounded-full bg-secondary">
          <Icon d={icon} color="#FFFFFF" size={18} />
        </View>
        <View className="flex-1">
          <Text className="font-madefor-semibold text-[11px] uppercase tracking-[1px] text-secondary">
            Action needed
          </Text>
          <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">{title}</Text>
        </View>
      </View>
      <View className="p-5">
        {subtitle ? (
          <Text className="mb-4 font-madefor text-[14px] leading-[21px]" style={{ color: palette.textMuted }}>
            {subtitle}
          </Text>
        ) : null}
        {children}
      </View>
    </View>
  );
}

/** Info card with an icon header (visit, inspection, completion...). */
export function InfoCard({
  icon,
  title,
  tint = colors.secondary,
  children,
  right,
}: PropsWithChildren<{ icon: string; title: string; tint?: string; right?: ReactNode }>) {
  const { palette } = useTheme();
  return (
    <Card>
      <View className="mb-3.5 flex-row items-center gap-3">
        <View
          className="h-9 w-9 items-center justify-center rounded-full"
          style={{ backgroundColor: `${tint}1A` }}
        >
          <Icon d={icon} color={tint} size={18} />
        </View>
        <Text style={{ color: palette.text }} className="flex-1 font-sora-semibold text-[15px]">{title}</Text>
        {right}
      </View>
      {children}
    </Card>
  );
}

export function Field({ label, value }: { label: string; value: string | null | undefined }) {
  const { palette } = useTheme();
  if (!value) return null;
  return (
    <View className="mb-3">
      <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
        {label}
      </Text>
      <Text style={{ color: palette.text }} className="mt-0.5 font-madefor-medium text-[14px] leading-[20px]">
        {value}
      </Text>
    </View>
  );
}

export function MediaStrip({ media, size = 76 }: { media: ComplaintMedia[]; size?: number }) {
  if (!media.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      {media.map((m) => (
        <View
          key={m.id}
          className="overflow-hidden rounded-[14px] bg-primary/10"
          style={{ width: size, height: size }}
        >
          <Image source={m.source} contentFit="cover" style={{ flex: 1 }} accessible={false} />
          {m.kind === 'video' ? (
            <View className="absolute inset-0 items-center justify-center bg-black/30">
              <Icon d={cIcons.play} color="#FFFFFF" size={22} />
            </View>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

/* -------------------------------- Journey --------------------------------- */

export function Journey({ complaint }: { complaint: ClientComplaint }) {
  const { palette, isDark } = useTheme();
  const steps = journeyOf(complaint);
  return (
    <Card>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        const done = s.state === 'done';
        const current = s.state === 'current';
        return (
          <View key={s.key} className="flex-row gap-3.5">
            <View className="items-center">
              <View
                className="h-7 w-7 items-center justify-center rounded-full"
                style={{
                  backgroundColor: done ? '#22C55E' : current ? colors.secondary : 'transparent',
                  borderWidth: done || current ? 0 : 2,
                  borderColor: palette.border,
                }}
              >
                {done ? (
                  <Icon d={cIcons.check} color="#FFFFFF" size={14} />
                ) : current ? (
                  <View className="h-2.5 w-2.5 rounded-full bg-white" />
                ) : null}
              </View>
              {last ? null : (
                <View
                  className="my-1 w-[2px] flex-1 rounded-full"
                  style={{
                    backgroundColor: done ? '#22C55E' : palette.border,
                    minHeight: 18,
                  }}
                />
              )}
            </View>
            <View className={`flex-1 ${last ? '' : 'pb-4'}`}>
              <Text
                style={{ color: done || current ? palette.text : palette.textMuted }}
                className="font-sora-semibold text-[14px]"
              >
                {s.label}
              </Text>
              {current ? (
                <Text className="font-madefor-medium text-[12px] text-secondary">In progress</Text>
              ) : s.detail && done ? (
                <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                  {formatDay(s.detail)}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/* ------------------------------ Review result ------------------------------ */

export function ReviewCard({ complaint }: { complaint: ClientComplaint }) {
  const { palette, isDark } = useTheme();
  const r = complaint.review;
  if (!r || r.outcome === 'more_info') return null;
  if (r.outcome === 'remote') {
    return (
      <InfoCard icon={cIcons.lightbulb} title="Resolved remotely" tint="#15803D">
        <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: palette.textMuted }}>
          Our team reviewed your complaint and it can be fixed without a visit. Please follow these
          steps:
        </Text>
        <View
          style={{ backgroundColor: isDark ? 'rgba(34,197,94,0.14)' : '#F0FDF4' }}
          className="mt-3 rounded-[16px] p-4"
        >
          <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px] leading-[21px]">
            {r.remote_instructions}
          </Text>
        </View>
        <Text className="mt-3 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          Still facing the issue? Message your team in Chat.
        </Text>
      </InfoCard>
    );
  }
  if (r.outcome === 'not_approved') {
    return (
      <InfoCard icon={cIcons.info} title="Not approved" tint="#B91C1C">
        <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: palette.textMuted }}>
          {r.remarks ?? 'Our team reviewed this complaint and could not approve it.'}
        </Text>
      </InfoCard>
    );
  }
  return (
    <InfoCard icon={cIcons.check} title="Approved for visit" tint="#15803D">
      <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: palette.textMuted }}>
        {r.remarks ?? 'Our team has approved a site visit for this complaint.'}
      </Text>
      <Text className="mt-1.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
        {formatDateTime(r.at)}
      </Text>
    </InfoCard>
  );
}

/* -------------------------------- More info -------------------------------- */

export function MoreInfoCard({
  complaint,
  onReply,
}: {
  complaint: ClientComplaint;
  onReply: (text: string, media: ComplaintMedia[]) => Promise<unknown>;
}) {
  const { palette } = useTheme();
  const open = complaint.info_requests.find((q) => !q.reply);
  const [busy, run] = useAction();
  const answered = complaint.info_requests.filter((q) => q.reply);
  const [text, setText] = useState('');
  const [media, setMedia] = useState<ComplaintMedia[]>([]);

  return (
    <>
      {open ? (
        <ActionCard
          icon={cIcons.info}
          title="More information required"
          subtitle="Our team needs a few more details to review your complaint."
        >
          <View style={{ backgroundColor: palette.surfaceMuted }} className="mb-4 rounded-[16px] border-l-[3px] border-secondary p-4">
            <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px] leading-[21px]">
              {open.question}
            </Text>
            <Text className="mt-2 font-madefor text-[11px]" style={{ color: palette.textMuted }}>
              {`Asked ${formatDateTime(open.at)}`}
            </Text>
          </View>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Type your reply"
            placeholderTextColor={palette.textMuted}
            multiline
            maxLength={2000}
            className="min-h-[96px] rounded-[16px] px-4 py-3 font-madefor text-[15px]"
            style={{
              textAlignVertical: 'top',
              backgroundColor: palette.surfaceMuted,
              borderWidth: 1,
              borderColor: palette.border,
              color: palette.text,
            }}
            accessibilityLabel="Your reply"
          />
          <View className="mt-3">
            <MediaPicker media={media} onChange={setMedia} max={5} />
          </View>
          <PrimaryButton
            label="Send reply"
            busy={busy}
            disabled={!text.trim() && !media.length}
            onPress={() =>
              void run(() => onReply(text.trim(), media)).then((ok) => {
                if (!ok) return;
                setText('');
                setMedia([]);
              })
            }
          />
        </ActionCard>
      ) : null}
      {answered.length ? (
        <View className={open ? 'mt-4' : ''}>
          <InfoCard icon={cIcons.info} title="Information you shared" tint="#1E4E8C">
            {answered.map((q, i) => (
              <View key={q.id} className={i ? 'mt-4 border-t border-primary/10 pt-4' : ''}>
                <Text className="font-madefor text-[13px] leading-[19px]" style={{ color: muted }}>
                  {q.question}
                </Text>
                {q.reply?.text ? (
                  <Text className="mt-2 font-madefor-medium text-[14px] leading-[20px] text-primary">
                    {q.reply.text}
                  </Text>
                ) : null}
                {q.reply?.media.length ? (
                  <View className="mt-2.5">
                    <MediaStrip media={q.reply.media} size={60} />
                  </View>
                ) : null}
              </View>
            ))}
          </InfoCard>
        </View>
      ) : null}
    </>
  );
}

/* --------------------------------- Charges -------------------------------- */

export function ChargesActionCard({
  charge,
  onApprove,
}: {
  charge: ComplaintCharge;
  onApprove: (preference: 'pay_now' | 'pay_at_visit') => Promise<unknown>;
}) {
  const { palette } = useTheme();
  const [agreed, setAgreed] = useState(false);
  const [busy, run] = useAction();
  const [pref, setPref] = useState<'pay_now' | 'pay_at_visit' | null>(null);
  const repair = charge.kind === 'repair';
  return (
    <ActionCard
      icon={cIcons.rupee}
      title={repair ? 'Approve the repair charges' : 'Approve the visit charges'}
      subtitle={
        repair
          ? 'Thanks for accepting the quotation. Please approve the charges and choose how you’d like to pay.'
          : 'Your complaint is approved for a site visit. Please approve the charges so we can schedule it.'
      }
    >
      <View
        style={{ backgroundColor: palette.surfaceMuted }}
        className="mb-4 flex-row items-center justify-between rounded-[16px] px-4 py-3.5"
      >
        <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px]">{charge.label}</Text>
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[18px]">
          {formatINR(charge.amount)}
        </Text>
      </View>

      <Pressable
        onPress={() => setAgreed((a) => !a)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
        className="flex-row items-center gap-3 rounded-[16px] border px-4 py-3.5"
        style={{
          borderColor: agreed ? colors.secondary : palette.border,
          backgroundColor: agreed ? 'rgba(226,88,39,0.1)' : palette.surface,
        }}
      >
        <View
          className="h-6 w-6 items-center justify-center rounded-[7px]"
          style={{
            backgroundColor: agreed ? colors.secondary : 'transparent',
            borderWidth: agreed ? 0 : 2,
            borderColor: palette.border,
          }}
        >
          {agreed ? <Icon d={cIcons.check} color="#FFFFFF" size={14} /> : null}
        </View>
        <Text style={{ color: palette.text }} className="flex-1 font-sora-semibold text-[13px] tracking-[0.3px]">
          I APPROVE THE CHARGES
        </Text>
      </Pressable>

      {agreed ? (
        <>
          <Text
            className="mb-2.5 mt-5 font-madefor-medium text-[12px] uppercase tracking-[1px]"
            style={{ color: palette.textMuted }}
          >
            How would you like to pay?
          </Text>
          <View className="flex-row gap-2.5">
            <ChoiceTile
              title="Pay now"
              subtitle="UPI · instant"
              icon={cIcons.rupee}
              selected={pref === 'pay_now'}
              onPress={() => setPref('pay_now')}
            />
            <ChoiceTile
              title={repair ? 'Pay at completion' : 'Pay during visit'}
              subtitle={repair ? 'Pay once the work is done' : 'Pay the team on site'}
              icon={cIcons.user}
              selected={pref === 'pay_at_visit'}
              onPress={() => setPref('pay_at_visit')}
            />
          </View>
        </>
      ) : null}

      <PrimaryButton
        label={pref === 'pay_now' ? 'Approve & pay' : 'Approve charges'}
        busy={busy}
        disabled={!agreed || !pref}
        onPress={() => pref && void run(() => onApprove(pref))}
      />
    </ActionCard>
  );
}

function ChoiceTile({
  title,
  subtitle,
  icon,
  selected,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      className="flex-1 rounded-[18px] border-[1.5px] p-3.5"
      style={{
        borderColor: selected ? colors.secondary : palette.border,
        backgroundColor: selected ? 'rgba(226,88,39,0.1)' : palette.surface,
      }}
    >
      <View className="flex-row items-center justify-between">
        <Icon d={icon} color={selected ? colors.secondary : palette.primary} size={20} />
        <View
          className="h-5 w-5 items-center justify-center rounded-full border-2"
          style={{ borderColor: selected ? colors.secondary : palette.border }}
        >
          {selected ? <View className="h-2.5 w-2.5 rounded-full bg-secondary" /> : null}
        </View>
      </View>
      <Text style={{ color: palette.text }} className="mt-3 font-sora-semibold text-[14px]">{title}</Text>
      <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
        {subtitle}
      </Text>
    </Pressable>
  );
}

/** Pay-now card: shows the amount and opens the UPI sheet. */
export function PaymentDueCard({ charge, onPay }: { charge: ComplaintCharge; onPay: () => void }) {
  const { palette } = useTheme();
  return (
    <ActionCard
      icon={cIcons.rupee}
      title="Complete the payment"
      subtitle={
        charge.payment?.status === 'rejected'
          ? `We couldn’t verify your last payment${charge.payment.note ? `: ${charge.payment.note}` : '.'} Please pay again and upload the screenshot.`
          : 'Pay by UPI, then upload the payment screenshot. Our accounts team will confirm it.'
      }
    >
      <View
        style={{ backgroundColor: palette.surfaceMuted }}
        className="mb-1 flex-row items-center justify-between rounded-[16px] px-4 py-3.5"
      >
        <Text style={{ color: palette.text }} className="flex-1 font-madefor-medium text-[14px]">{charge.label}</Text>
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[18px]">
          {formatINR(charge.amount)}
        </Text>
      </View>
      <PrimaryButton label="Pay now" onPress={onPay} />
    </ActionCard>
  );
}

/** Charges and payments so far (read-only). */
export function PaymentsInfoCard({ charges }: { charges: ComplaintCharge[] }) {
  const { palette, isDark } = useTheme();
  const settled = charges.filter((c) => c.approved);
  if (!settled.length) return null;
  return (
    <InfoCard icon={cIcons.rupee} title="Charges & payments" tint={isDark ? '#60A5FA' : '#1E4E8C'}>
      {settled.map((c, i) => {
        const p = c.payment;
        const status = p
          ? p.status === 'verified'
            ? { text: 'Paid', color: isDark ? '#4ADE80' : '#15803D' }
            : p.status === 'verifying'
              ? { text: 'Verifying payment', color: isDark ? '#FBBF24' : '#B45309' }
              : { text: 'Payment not received', color: isDark ? '#F87171' : '#B91C1C' }
          : c.preference === 'pay_at_visit'
            ? {
                text: c.kind === 'repair' ? 'Pay at completion' : 'Pay during visit',
                color: isDark ? '#60A5FA' : '#1E4E8C',
              }
            : { text: 'Awaiting payment', color: isDark ? '#FBBF24' : '#B45309' };
        return (
          <View
            key={c.id}
            style={i ? { borderTopWidth: 1, borderTopColor: palette.border } : undefined}
            className={`flex-row items-center gap-3 ${i ? 'mt-3 pt-3' : ''}`}
          >
            <View className="flex-1">
              <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px]">{c.label}</Text>
              <Text
                className="mt-0.5 font-madefor-semibold text-[12px]"
                style={{ color: status.color }}
              >
                {status.text}
              </Text>
            </View>
            <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
              {formatINR(c.amount)}
            </Text>
          </View>
        );
      })}
    </InfoCard>
  );
}

/* ---------------------------------- Pay ----------------------------------- */

export function PaySheet({
  visible,
  onClose,
  charge,
  code,
  payee,
  onSubmitted,
}: {
  visible: boolean;
  onClose: () => void;
  charge: ComplaintCharge | null;
  code: string;
  payee: UpiPayee | null;
  onSubmitted: (screenshot: ComplaintMedia) => Promise<unknown>;
}) {
  const { palette } = useTheme();
  const [shot, setShot] = useState<ComplaintMedia | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, run] = useAction();
  if (!charge) return null;

  if (!payee) {
    return (
      <Sheet visible={visible} onClose={onClose} title="Pay by UPI" subtitle={code}>
        <Text className="font-madefor text-[14px] leading-[21px]" style={{ color: palette.textMuted }}>
          Online payment isn’t set up yet. Please message your project team in Chat and they’ll
          share how to pay.
        </Text>
        <PrimaryButton label="OK" onPress={onClose} />
      </Sheet>
    );
  }
  const link = upiLink(payee, charge.amount, `${code} ${charge.label}`);

  const pickShot = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled) return;
    const a = res.assets[0];
    setShot({
      id: `shot-${Date.now()}`,
      kind: 'photo',
      source: { uri: a.uri },
      mime: a.mimeType ?? 'image/jpeg',
      name: a.fileName ?? undefined,
    });
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Pay by UPI"
      subtitle={`${code} · ${charge.label}`}
    >
      <View
        className="items-center rounded-[24px] p-5"
        style={[cardShadow, { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }]}
      >
        <Text
          className="font-madefor text-[12px] uppercase tracking-[1px]"
          style={{ color: palette.textMuted }}
        >
          Amount
        </Text>
        <Text style={{ color: palette.text }} className="mt-0.5 font-sora-semibold text-[30px] tracking-[-0.5px]">
          {formatINR(charge.amount)}
        </Text>
        <View className="mt-4 rounded-[18px] border border-primary/10 bg-white p-3">
          <QRCode value={link} size={176} color={colors.primary} backgroundColor="#FFFFFF" />
        </View>
        <Text
          className="mt-3 text-center font-madefor text-[12px] leading-[17px]"
          style={{ color: palette.textMuted }}
        >
          Scan with any UPI app from another phone, or pay with a UPI app on this phone.
        </Text>
        <Pressable
          onPress={() =>
            Linking.openURL(link).catch(() =>
              Alert.alert('No UPI app found', 'Scan the QR code or pay to the UPI ID below.'),
            )
          }
          accessibilityRole="button"
          style={{ backgroundColor: colors.secondary }}
          className="mt-4 min-h-12 w-full flex-row items-center justify-center gap-2 rounded-full active:opacity-85"
        >
          <Text className="font-sora-semibold text-[14px] text-white">Pay with UPI app</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            void Clipboard.setStringAsync(payee.vpa);
            setCopied(true);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Copy UPI ID ${payee.vpa}`}
          style={{ backgroundColor: palette.surfaceMuted }}
          className="mt-3 flex-row items-center gap-2 rounded-full px-4 py-2.5"
        >
          <Text style={{ color: palette.text }} className="font-madefor-medium text-[13px]">{payee.vpa}</Text>
          <Icon
            d={copied ? cIcons.check : cIcons.copy}
            color={copied ? '#22C55E' : palette.textMuted}
            size={15}
          />
        </Pressable>
      </View>

      <Text
        className="mb-2.5 mt-5 font-madefor-medium text-[12px] uppercase tracking-[1px]"
        style={{ color: palette.textMuted }}
      >
        After paying
      </Text>
      <Pressable
        onPress={() => void pickShot()}
        accessibilityRole="button"
        accessibilityLabel={shot ? 'Change payment screenshot' : 'Upload payment screenshot'}
        className="flex-row items-center gap-3.5 rounded-[20px] border-[1.5px] border-dashed p-3.5"
        style={{
          backgroundColor: palette.surface,
          borderColor: shot ? '#22C55E' : palette.border,
        }}
      >
        <View style={{ backgroundColor: palette.surfaceMuted }} className="h-14 w-14 items-center justify-center overflow-hidden rounded-[12px]">
          {shot ? (
            <Image source={shot.source} contentFit="cover" style={{ width: 56, height: 56 }} />
          ) : (
            <Icon d={cIcons.image} color={palette.textMuted} size={22} />
          )}
        </View>
        <View className="flex-1">
          <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">
            {shot ? 'Screenshot added' : 'Upload payment screenshot'}
          </Text>
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            {shot ? 'Tap to change' : 'From your UPI app’s success screen'}
          </Text>
        </View>
      </Pressable>
      <PrimaryButton
        label="Submit payment"
        busy={busy}
        disabled={!shot}
        onPress={() =>
          shot &&
          void run(() => onSubmitted(shot)).then((ok) => {
            if (ok) setShot(null);
          })
        }
      />
    </Sheet>
  );
}

/* ---------------------------------- Visit --------------------------------- */

export function VisitCard({ complaint }: { complaint: ClientComplaint }) {
  const { palette } = useTheme();
  const visit =
    [...complaint.visits].reverse().find((v) => v.status !== 'completed') ??
    complaint.visits.at(-1);
  if (!visit) return null;
  const upcoming = visit.status !== 'completed';
  const d = new Date(visit.at);
  return (
    <InfoCard
      icon={cIcons.calendar}
      title={upcoming ? 'Visit scheduled' : 'Visit completed'}
      tint={upcoming ? '#1E4E8C' : '#15803D'}
      right={
        visit.status === 'rescheduled' ? (
          <View className="rounded-full bg-amber-500/15 px-2.5 py-1">
            <Text className="font-madefor-semibold text-[11px] text-amber-700">Rescheduled</Text>
          </View>
        ) : null
      }
    >
      <View className="flex-row items-center gap-4">
        <View className="h-[68px] w-[60px] items-center justify-center rounded-[16px] bg-primary">
          <Text className="font-madefor-medium text-[11px] uppercase text-white/70">
            {d.toLocaleString('en-IN', { month: 'short' })}
          </Text>
          <Text className="font-sora-semibold text-[24px] leading-[28px] text-white">
            {d.getDate()}
          </Text>
        </View>
        <View className="flex-1">
          <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
            {d.toLocaleString('en-IN', { weekday: 'long' })}
            {upcoming && !visit.all_day
              ? `, ${d.toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
              : ''}
          </Text>
          <View className="mt-1.5 flex-row items-center gap-1.5">
            <View style={{ backgroundColor: palette.surfaceMuted }} className="rounded-full px-2.5 py-1">
              <Text style={{ color: palette.text }} className="font-madefor-semibold text-[12px]">{`${visit.type} visit`}</Text>
            </View>
          </View>
          <Text className="mt-1.5 font-madefor text-[13px]" style={{ color: palette.textMuted }}>
            {visit.team}
          </Text>
        </View>
      </View>
    </InfoCard>
  );
}

/* -------------------------------- Inspection ------------------------------- */

export function InspectionCard({ complaint }: { complaint: ClientComplaint }) {
  const i = complaint.inspection;
  if (!i) return null;
  return (
    <InfoCard icon={cIcons.doc} title="After inspection" tint="#1E4E8C">
      <Field
        label="Expected completion"
        value={formatDay(i.expected_completion_date) ?? 'To be confirmed'}
      />
      <Field label="Remarks" value={i.remarks} />
    </InfoCard>
  );
}

/* -------------------------------- Quotation -------------------------------- */

export function QuotationCard({
  complaint,
  onAccept,
  onReject,
}: {
  complaint: ClientComplaint;
  onAccept: (payment: 'pay_now' | 'at_completion' | null) => Promise<unknown>;
  onReject: (reason: string) => Promise<unknown>;
}) {
  const { palette, isDark } = useTheme();
  const q = complaint.quotation;
  const [rejecting, setRejecting] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [pay, setPay] = useState<'pay_now' | 'at_completion' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, run] = useAction();
  if (!q) return null;
  const pending = q.status === 'shared';
  const hasAmount = q.payable > 0;

  const details = (
    <>
      {q.files?.length ? (
        <View className="mb-2 gap-2">
          {q.files.map((f) => (
            <QuotationFile key={f.id} file={f} />
          ))}
        </View>
      ) : null}
      {q.items.map((it, i) => (
        <View
          key={i}
          style={{ borderBottomWidth: 1, borderBottomColor: palette.border }}
          className="flex-row items-start gap-3 py-2.5"
        >
          <Text style={{ color: palette.text }} className="flex-1 font-madefor text-[14px] leading-[20px]">
            {it.name}
            {it.qty > 1 ? <Text style={{ color: palette.textMuted }}>{`  × ${it.qty}`}</Text> : null}
          </Text>
          <Text style={{ color: palette.text }} className="font-madefor-medium text-[14px]">
            {formatINR(it.amount)}
          </Text>
        </View>
      ))}
      {q.items.length ? (
        <>
          <Row label="Subtotal" value={formatINR(q.subtotal)} />
          <Row label="GST" value={formatINR(q.tax)} />
        </>
      ) : null}
      {q.warranty_covered > 0 ? (
        <Row
          label="Covered under warranty"
          value={`−${formatINR(q.warranty_covered)}`}
          color={isDark ? '#4ADE80' : '#15803D'}
        />
      ) : null}
      <View
        style={{ backgroundColor: palette.surfaceMuted }}
        className="mt-2 flex-row items-center justify-between rounded-[14px] px-3.5 py-3"
      >
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">You pay</Text>
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[18px]">
          {hasAmount ? formatINR(q.payable) : q.files?.length ? 'As per quotation' : formatINR(0)}
        </Text>
      </View>
    </>
  );

  if (!pending) {
    return (
      <InfoCard
        icon={cIcons.doc}
        title="Quotation"
        tint="#1E4E8C"
        right={
          <View
            className="rounded-full px-2.5 py-1"
            style={{ backgroundColor: q.status === 'accepted' ? '#DCFCE7' : '#FEE2E2' }}
          >
            <Text
              className="font-madefor-semibold text-[11px]"
              style={{ color: q.status === 'accepted' ? '#15803D' : '#B91C1C' }}
            >
              {q.status === 'accepted' ? 'Accepted' : 'Rejected'}
            </Text>
          </View>
        }
      >
        {details}
        {q.reject_reason ? (
          <Text className="mt-3 font-madefor text-[13px]" style={{ color: body }}>
            {`Your reason: ${q.reject_reason}`}
          </Text>
        ) : null}
      </InfoCard>
    );
  }

  return (
    <ActionCard
      icon={cIcons.doc}
      title="Review the quotation"
      subtitle="Additional work or material is needed. Please review the quotation and accept it so we can proceed."
    >
      {details}
      {rejecting ? (
        <>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Reason for rejecting (required)"
            placeholderTextColor="rgba(73,54,48,0.4)"
            multiline
            maxLength={1000}
            autoFocus
            className="mt-4 min-h-[84px] rounded-[16px] border border-primary/15 bg-white px-4 py-3 font-madefor text-[15px] text-primary"
            style={{ textAlignVertical: 'top' }}
            accessibilityLabel="Reason for rejecting"
          />
          <View className="mt-3 flex-row gap-2.5">
            <SecondaryButton label="Back" onPress={() => setRejecting(false)} />
            <PrimaryButton
              label="Reject quotation"
              danger
              flex
              busy={busy}
              disabled={!reason.trim()}
              onPress={() => void run(() => onReject(reason.trim()))}
            />
          </View>
        </>
      ) : accepting && hasAmount ? (
        <>
          <Text
            className="mb-2.5 mt-5 font-madefor-medium text-[12px] uppercase tracking-[1px]"
            style={{ color: muted }}
          >
            How would you like to pay?
          </Text>
          <View className="flex-row gap-2.5">
            <ChoiceTile
              title="Pay now"
              subtitle="UPI · instant"
              icon={cIcons.rupee}
              selected={pay === 'pay_now'}
              onPress={() => setPay('pay_now')}
            />
            <ChoiceTile
              title="Pay at completion"
              subtitle="Pay once the work is done"
              icon={cIcons.check}
              selected={pay === 'at_completion'}
              onPress={() => setPay('at_completion')}
            />
          </View>
          <View className="mt-4 flex-row gap-2.5">
            <SecondaryButton label="Back" onPress={() => setAccepting(false)} />
            <PrimaryButton
              label="Accept quotation"
              flex
              busy={busy}
              disabled={!pay}
              onPress={() => void run(() => onAccept(pay))}
            />
          </View>
        </>
      ) : (
        <View className="mt-4 flex-row gap-2.5">
          <SecondaryButton label="Reject" onPress={() => setRejecting(true)} />
          <PrimaryButton
            label="Accept quotation"
            flex
            busy={busy}
            onPress={() => (hasAmount ? setAccepting(true) : void run(() => onAccept(null)))}
          />
        </View>
      )}
    </ActionCard>
  );
}

/** A quotation document; opens in the in-app viewer. */
function QuotationFile({ file }: { file: ComplaintFile }) {
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const image = file.mime.startsWith('image/');
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Open ${file.name}`}
        style={{
          backgroundColor: palette.surfaceMuted,
          borderWidth: 1,
          borderColor: palette.border,
        }}
        className="flex-row items-center gap-3 rounded-[16px] p-3 active:opacity-70"
      >
        <View className="h-11 w-11 items-center justify-center overflow-hidden rounded-[12px] bg-[#E6EEF9]">
          {image ? (
            <Image source={{ uri: file.url }} contentFit="cover" style={{ width: 44, height: 44 }} />
          ) : (
            <Icon d={cIcons.doc} color="#1E4E8C" size={20} />
          )}
        </View>
        <View className="flex-1">
          <Text style={{ color: palette.text }} numberOfLines={1} className="font-madefor-semibold text-[14px]">
            {file.name}
          </Text>
          <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            Tap to view the quotation
          </Text>
        </View>
        <Icon d={icons.chevronRight} color={palette.textMuted} size={16} />
      </Pressable>
      {image ? (
        <UniversalImageViewer
          visible={open}
          images={[{ uri: file.url, name: file.name }]}
          onClose={() => setOpen(false)}
        />
      ) : (
        <UniversalDocumentViewer
          visible={open}
          file={{ name: file.name, url: file.url, mimeType: file.mime }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View className="flex-row justify-between py-2">
      <Text className="font-madefor text-[13px]" style={{ color: muted }}>
        {label}
      </Text>
      <Text className="font-madefor-medium text-[13px]" style={{ color: color ?? colors.primary }}>
        {value}
      </Text>
    </View>
  );
}

/* -------------------------------- Completion ------------------------------- */

export function CompletionCard({ complaint }: { complaint: ClientComplaint }) {
  const c = complaint.completion;
  if (!c) return null;
  return (
    <InfoCard icon={cIcons.check} title="Work completed" tint="#15803D">
      <View className="mb-3 flex-row gap-2.5">
        <Pill label="Pending work" value={c.pending_work ?? 'None'} good={!c.pending_work} />
        <Pill
          label="Payment"
          value={c.payment_complete ? 'Complete' : 'Due'}
          good={c.payment_complete}
        />
      </View>
      <Field label="Completion remarks" value={c.remarks} />
      {c.media.length ? (
        <>
          <Text className="mb-2 font-madefor text-[12px]" style={{ color: muted }}>
            After-work photos
          </Text>
          <MediaStrip media={c.media} size={88} />
        </>
      ) : null}
    </InfoCard>
  );
}

function Pill({ label, value, good }: { label: string; value: string; good: boolean }) {
  return (
    <View
      className="flex-1 rounded-[16px] px-3.5 py-3"
      style={{ backgroundColor: good ? '#F0FDF4' : '#FFF7ED' }}
    >
      <Text className="font-madefor text-[11px]" style={{ color: muted }}>
        {label}
      </Text>
      <Text
        className="mt-0.5 font-sora-semibold text-[14px]"
        style={{ color: good ? '#15803D' : '#B45309' }}
      >
        {value}
      </Text>
    </View>
  );
}

/* --------------------------------- Feedback -------------------------------- */

export function FeedbackCard({
  complaint,
  onSubmit,
}: {
  complaint: ClientComplaint;
  onSubmit: (payload: {
    answers?: { question_id: number; star_rating: number }[];
    overall_rating_id?: number;
    satisfied?: boolean;
    rating?: number;
    remarks: string | null;
  }) => Promise<unknown>;
}) {
  const { palette } = useTheme();
  const master = complaint.feedback_master;
  const questions = master?.questions ?? [];
  const ratings = master?.ratings ?? [];
  const useMasterFlow = Boolean(master?.enabled && questions.length > 0 && ratings.length > 0);

  const [open, setOpen] = useState(true);
  const [busy, run] = useAction();
  const [rating, setRating] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [remarks, setRemarks] = useState('');

  const allAnswered = useMasterFlow && questions.every((q) => (answers[q.id] ?? 0) >= 1);

  return (
    <>
      <ActionCard
        icon={cIcons.star}
        title="Share your feedback"
        subtitle="Your complaint has been resolved. Rate our work and share your experience."
      >
        <PrimaryButton label="Rate our work" onPress={() => setOpen(true)} />
      </ActionCard>

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Rate our work"
        subtitle={
          useMasterFlow
            ? `${complaint.code} · Rate each parameter from 1 to 5 stars`
            : `${complaint.code} · How satisfied are you with the resolution?`
        }
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 520 }}
        >
          {useMasterFlow ? (
            <View className="gap-3.5">
              {questions.map((q, idx) => {
                const val = answers[q.id] ?? 0;
                return (
                  <View
                    key={q.id}
                    style={{
                      backgroundColor: palette.surface,
                      borderWidth: 1,
                      borderColor: palette.border,
                    }}
                    className="rounded-[18px] p-4"
                  >
                    <Text
                      className="font-madefor-medium text-[11px] uppercase tracking-[0.8px]"
                      style={{ color: palette.textMuted }}
                    >
                      {q.evaluation_parameter}
                    </Text>
                    <Text style={{ color: palette.text }} className="mt-1 font-madefor-semibold text-[14px]">
                      {idx + 1}. {q.question}
                    </Text>
                    <View className="mt-2.5 flex-row gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Pressable
                          key={n}
                          onPress={() => {
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: prev[q.id] === n ? n - 1 : n,
                            }));
                            void Haptics.selectionAsync();
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
                          accessibilityState={{ selected: val >= n }}
                          hitSlop={4}
                        >
                          <StarIcon filled={val >= n} size={28} />
                        </Pressable>
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View
              style={{
                backgroundColor: palette.surface,
                borderWidth: 1,
                borderColor: palette.border,
              }}
              className="items-center rounded-[20px] px-4 py-5"
            >
              <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                How was our work?
              </Text>
              <Text style={{ color: palette.textMuted }} className="mt-1 text-center font-madefor text-[12px]">
                Tap a star to rate your experience
              </Text>
              <View className="mt-4 flex-row justify-center gap-2.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => {
                      setRating((prev) => (prev === n ? n - 1 : n));
                      void Haptics.selectionAsync();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
                    accessibilityState={{ selected: rating >= n }}
                    hitSlop={4}
                  >
                    <StarIcon filled={rating >= n} size={36} />
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          <TextInput
            value={remarks}
            onChangeText={setRemarks}
            placeholder="Additional comments (optional)"
            placeholderTextColor={palette.textMuted}
            multiline
            maxLength={2000}
            className="mt-4 min-h-[92px] rounded-[16px] px-4 py-3 font-madefor text-[15px]"
            style={{
              textAlignVertical: 'top',
              backgroundColor: palette.surface,
              borderWidth: 1,
              borderColor: palette.border,
              color: palette.text,
            }}
            accessibilityLabel="Additional comments"
          />

          <View className="mt-4 flex-row gap-2.5">
            <SecondaryButton label="Later" onPress={() => setOpen(false)} />
            <PrimaryButton
              label="Submit Feedback"
              flex
              busy={busy}
              disabled={useMasterFlow ? !allAnswered : rating === 0}
              onPress={() => {
                if (useMasterFlow) {
                  if (!allAnswered) return;
                  void run(() =>
                    onSubmit({
                      answers: questions.map((q) => ({
                        question_id: q.id,
                        star_rating: answers[q.id]!,
                      })),
                      remarks: remarks.trim() || null,
                    }),
                  ).then((ok) => {
                    if (ok) setOpen(false);
                  });
                } else {
                  if (rating === 0) return;
                  void run(() =>
                    onSubmit({
                      rating,
                      remarks: remarks.trim() || null,
                    }),
                  ).then((ok) => {
                    if (ok) setOpen(false);
                  });
                }
              }}
            />
          </View>
        </ScrollView>
      </Sheet>
    </>
  );
}

function StarIcon({ filled, size = 36 }: { filled: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={cIcons.star}
        fill={filled ? '#F59E0B' : 'none'}
        stroke={filled ? '#F59E0B' : 'rgba(73,54,48,0.3)'}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function FeedbackGiven({ complaint }: { complaint: ClientComplaint }) {
  const { palette } = useTheme();
  const df = complaint.detailed_feedback;
  if (df) {
    return (
      <InfoCard icon={cIcons.star} title="Your feedback (Submitted)" tint="#B45309">
        {df.answers.length > 0 ? (
          <>
            <View
              style={{
                backgroundColor: palette.surfaceMuted,
                borderWidth: 1,
                borderColor: palette.border,
              }}
              className="mb-3 rounded-[14px] p-3.5"
            >
              <View className="flex-row items-center justify-between">
                <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
                  {df.overall_rating} ({df.overall_score})
                </Text>
                <Text className="font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                  Avg {df.average_star_rating}/5
                </Text>
              </View>
              <Text className="mt-0.5 font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                {df.overall_satisfaction_level}
              </Text>
            </View>
            <View className="gap-2.5">
              {df.answers.map((ans, idx) => (
                <View
                  key={ans.id}
                  style={{
                    backgroundColor: palette.surfaceMuted,
                    borderWidth: 1,
                    borderColor: palette.border,
                  }}
                  className="rounded-[12px] p-3"
                >
                  <Text className="font-madefor text-[11px] uppercase" style={{ color: palette.textMuted }}>
                    {ans.evaluation_parameter}
                  </Text>
                  <Text style={{ color: palette.text }} className="mt-0.5 font-madefor-medium text-[13px]">
                    {idx + 1}. {ans.question_text}
                  </Text>
                  <View className="mt-1.5 flex-row gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <StarIcon key={n} filled={ans.star_rating >= n} size={18} />
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : df.overall_numeric_score > 0 ? (
          <View className="mb-2 flex-row gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <StarIcon key={n} filled={df.overall_numeric_score >= n} size={22} />
            ))}
          </View>
        ) : null}
        {df.remarks ? (
          <Text className="mt-1 font-madefor text-[13px]" style={{ color: body }}>
            {`“${df.remarks}”`}
          </Text>
        ) : null}
        <Text className="mt-2 font-madefor text-[11px]" style={{ color: muted }}>
          Submitted on {formatDay(df.submitted_at)}
        </Text>
      </InfoCard>
    );
  }

  const f = complaint.feedback;
  if (!f) return null;
  return (
    <InfoCard icon={cIcons.star} title="Your feedback" tint="#B45309">
      <View className="flex-row gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <StarIcon key={n} filled={f.rating >= n} size={22} />
        ))}
      </View>
      <Text style={{ color: palette.text }} className="mt-2 font-madefor-semibold text-[14px]">
        {f.satisfied ? 'Satisfied with the work' : 'Not satisfied, under review'}
      </Text>
      {f.remarks ? (
        <Text className="mt-1 font-madefor text-[13px]" style={{ color: palette.textMuted }}>
          {`“${f.remarks}”`}
        </Text>
      ) : null}
    </InfoCard>
  );
}

/** Final banner on closed / withdrawn complaints. */
export function ClosedBanner({ complaint }: { complaint: ClientComplaint }) {
  if (complaint.status !== 'closed' && complaint.status !== 'cancelled') return null;
  const closed = complaint.status === 'closed';
  return (
    <View
      className="flex-row items-center gap-3.5 rounded-[22px] p-4"
      style={{ backgroundColor: closed ? '#DCFCE7' : 'rgba(73,54,48,0.07)' }}
    >
      <View
        className="h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: closed ? '#22C55E' : '#8C7B74' }}
      >
        <Icon d={closed ? cIcons.check : cIcons.close} color="#FFFFFF" size={18} />
      </View>
      <View className="flex-1">
        <Text
          className="font-sora-semibold text-[15px] tracking-[0.3px]"
          style={{ color: closed ? '#15803D' : colors.primary }}
        >
          {closed ? 'COMPLAINT CLOSED' : 'Complaint withdrawn'}
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: muted }}>
          {closed
            ? `Closed on ${formatDay(complaint.closed_at)}`
            : (complaint.cancel_reason ?? `Withdrawn on ${formatDay(complaint.closed_at)}`)}
        </Text>
      </View>
    </View>
  );
}

/* --------------------------------- Inputs --------------------------------- */

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  danger = false,
  flex = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  flex?: boolean;
  /** Request in flight: shows a spinner and ignores taps. */
  busy?: boolean;
}) {
  return (
    <Pressable
      onPress={() => {
        if (busy) return;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      className={`${flex ? 'flex-1' : 'mt-5'} min-h-[52px] items-center justify-center rounded-full px-5 active:opacity-85`}
      style={{
        backgroundColor: disabled ? 'rgba(73,54,48,0.15)' : danger ? '#DC2626' : colors.secondary,
      }}
    >
      {busy ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text
          className={`font-sora-semibold text-[15px] ${disabled ? 'text-primary/40' : 'text-white'}`}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface }}
      className="min-h-[52px] items-center justify-center rounded-full px-6 active:opacity-70"
    >
      <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">{label}</Text>
    </Pressable>
  );
}

/** A photo or video picked on this phone, ready to upload. */
export const pickedMedia = (a: ImagePicker.ImagePickerAsset, i = 0): ComplaintMedia => ({
  id: `${Date.now()}-${i}`,
  kind: a.type === 'video' ? 'video' : 'photo',
  source: { uri: a.uri },
  mime: a.mimeType ?? (a.type === 'video' ? 'video/mp4' : 'image/jpeg'),
  name: a.fileName ?? undefined,
});

/** Photo / video picker with thumbnails. */
export function MediaPicker({
  media,
  onChange,
  max,
}: {
  media: ComplaintMedia[];
  onChange: (m: ComplaintMedia[]) => void;
  max: number;
}) {
  const add = async (camera: boolean) => {
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images', 'videos'],
      quality: 0.8,
      videoMaxDuration: 60,
      ...(camera ? {} : { allowsMultipleSelection: true, selectionLimit: max - media.length }),
    };
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    }
    const res = camera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled) return;
    const added = res.assets.map(pickedMedia);
    onChange([...media, ...added].slice(0, max));
  };

  const choose = () =>
    Alert.alert('Add photo or video', undefined, [
      { text: 'Take photo', onPress: () => void add(true) },
      { text: 'Choose from gallery', onPress: () => void add(false) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      {media.map((m) => (
        <View key={m.id} className="h-[76px] w-[76px] overflow-hidden rounded-[14px] bg-primary/10">
          <Image source={m.source} contentFit="cover" style={{ flex: 1 }} accessible={false} />
          {m.kind === 'video' ? (
            <View className="absolute inset-0 items-center justify-center bg-black/30">
              <Icon d={cIcons.play} color="#FFFFFF" size={20} />
            </View>
          ) : null}
          <Pressable
            onPress={() => onChange(media.filter((x) => x.id !== m.id))}
            accessibilityRole="button"
            accessibilityLabel="Remove"
            hitSlop={6}
            className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/55"
          >
            <Icon d={cIcons.close} color="#FFFFFF" size={12} />
          </Pressable>
        </View>
      ))}
      {media.length < max ? (
        <Pressable
          onPress={choose}
          accessibilityRole="button"
          accessibilityLabel="Add photo or video"
          className="h-[76px] w-[76px] items-center justify-center rounded-[14px] border-[1.5px] border-dashed border-primary/25 bg-white"
        >
          <Icon d={cIcons.camera} color={muted} size={22} />
          <Text className="mt-1 font-madefor-medium text-[11px]" style={{ color: muted }}>
            {`${media.length}/${max}`}
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

/* ---------------------------------- Sheet --------------------------------- */

export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: PropsWithChildren<{ visible: boolean; onClose: () => void; title: string; subtitle?: string }>) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View className="flex-1 justify-end">
        <Pressable
          className="absolute inset-0"
          style={{ backgroundColor: 'rgba(36,27,23,0.45)' }}
          onPress={onClose}
          accessibilityLabel="Close"
        />
        <View
          className="max-h-[92%] rounded-t-[32px] pt-3"
          style={{
            backgroundColor: palette.background,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
          }}
        >
          <View style={{ backgroundColor: palette.border }} className="mb-3 h-1.5 w-11 self-center rounded-full" />
          <View className="mb-4 flex-row items-start justify-between gap-3 px-5">
            <View className="flex-1">
              <Text
                accessibilityRole="header"
                style={{ color: palette.text }}
                className="font-sora-semibold text-[22px] tracking-[-0.5px]"
              >
                {title}
              </Text>
              {subtitle ? (
                <Text className="mt-0.5 font-madefor text-[13px]" style={{ color: palette.textMuted }}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              className="h-9 w-9 items-center justify-center rounded-full bg-primary/[0.07]"
            >
              <Icon d={cIcons.close} color={colors.primary} size={16} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 20 }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/* --------------------------------- Header --------------------------------- */

export function ScreenHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
}) {
  const { palette } = useTheme();
  return (
    <View className="mb-5 flex-row items-center gap-3.5">
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={6}
        style={{ backgroundColor: palette.surface, borderColor: palette.border }}
        className="h-11 w-11 items-center justify-center rounded-full border active:opacity-60"
      >
        <Icon d={icons.chevronLeft} color={palette.primary} size={20} />
      </Pressable>
      <View className="flex-1">
        <Text
          accessibilityRole="header"
          style={{ color: palette.text }}
          className="font-sora-semibold text-[24px] leading-[30px] tracking-[-0.8px]"
        >
          {title}
          <Text className="text-secondary">.</Text>
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="font-madefor text-[13px]" style={{ color: palette.textMuted }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
