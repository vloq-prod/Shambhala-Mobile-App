import { useEffect, useMemo, useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cardShadow, Icon } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import {
  designReviewError,
  useSubmitDesignReview,
  type ClientDocsSummary,
  type DesignReviewItemType,
  type DesignReviewSummary,
} from '@/lib/projects-api';
import { useTheme } from '@/providers/theme-provider';

// Client design review for the merged "Client Docs & Approval" stage:
// approve the designs, or ask for changes on specific items with a remark.

const muted = '#7A6862';
const body = '#6B5A54';
const canvas = '#F7F4F1';

const REVIEW_ICONS = {
  check: 'M20 6 9 17l-5-5',
  close: 'M18 6 6 18M6 6l12 12',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  refresh: 'M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5',
  quote: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  sparkle: 'M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9zM19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
} as const;

export type ReviewTagTone = 'changes' | 'revised';

/** Amber for "Changes required", green for "Approve"; text colours keep AA contrast. */
const ACTION_COLORS = {
  changes: {
    bg: '#F59E0B',
    fg: '#3D2300',
    shadow: '#F59E0B',
    soft: '#FFF6E5',
    border: '#F6CF8A',
    text: '#8A5300',
  },
  approve: { bg: '#15803D', fg: '#FFFFFF', shadow: '#15803D' },
} as const;

const actionShadow = (color: string) => ({
  shadowColor: color,
  shadowOpacity: 0.28,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
});

/** Small pill shown on documents and selections the client flagged. */
export function ReviewTag({ tone }: { tone: ReviewTagTone }) {
  const palette =
    tone === 'changes'
      ? { bg: '#FEF3C7', fg: '#B45309', label: 'Changes required', icon: REVIEW_ICONS.edit }
      : { bg: '#E6EEF9', fg: '#1E4E8C', label: 'Revised', icon: REVIEW_ICONS.refresh };
  return (
    <View className="flex-row items-center gap-1 rounded-full px-2 py-0.5" style={{ backgroundColor: palette.bg }}>
      <Icon d={palette.icon} color={palette.fg} size={10} />
      <Text className="font-madefor-semibold text-[10.5px]" style={{ color: palette.fg }}>
        {palette.label}
      </Text>
    </View>
  );
}

/** Header copy and icon for each review state. */
export function reviewHeadline(review: DesignReviewSummary | null | undefined, fallbackApproved: boolean) {
  const status = review?.status ?? (fallbackApproved ? 'APPROVED' : 'NOT_READY');
  const resent = !!review?.change_request?.resent_at;
  switch (status) {
    case 'APPROVED':
      return {
        icon: REVIEW_ICONS.check,
        tint: '#3B6E4C',
        bg: '#E5F2E8',
        title: 'Designs approved',
        text: 'Thank you! Your project now moves to technical checks.',
      };
    case 'CHANGES_REQUIRED':
      return {
        icon: REVIEW_ICONS.edit,
        tint: '#B45309',
        bg: '#FEF3C7',
        title: 'Changes requested',
        text: 'Your design team is working on the changes you asked for.',
      };
    case 'PENDING':
      return {
        icon: resent ? REVIEW_ICONS.refresh : REVIEW_ICONS.check,
        tint: colors.secondary,
        bg: '#FCE9DF',
        title: resent ? 'Revised designs ready' : 'Ready for your review',
        text: 'Go through the presentation and selections, then approve or ask for changes.',
      };
    default:
      return {
        icon: REVIEW_ICONS.clock,
        tint: '#B45309',
        bg: '#FEF3C7',
        title: 'Designs in progress',
        text: 'Your design team is finalising your presentation and selections.',
      };
  }
}

/** What the client asked to change, with progress on each item. */
export function ChangeRequestCard({ review }: { review: DesignReviewSummary }) {
  const request = review.change_request;
  if (!request || review.status === 'APPROVED' || review.status === 'NOT_READY') return null;
  const { palette } = useTheme();
  const done = request.items.filter((i) => i.revised).length;

  return (
    <View
      className="mt-6 overflow-hidden rounded-[22px]"
      style={[cardShadow, { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }]}
    >
      <View
        style={{ borderBottomWidth: 1, borderBottomColor: palette.border }}
        className="flex-row items-center justify-between gap-3 px-4 py-3.5"
      >
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">Your requested changes</Text>
        <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: palette.surfaceMuted }}>
          <Text style={{ color: palette.text }} className="font-madefor-semibold text-[11px]">
            {`${done}/${request.items.length} updated`}
          </Text>
        </View>
      </View>
      {request.remark ? (
        <View className="mx-4 mt-3.5 flex-row gap-2 rounded-xl px-3 py-2.5" style={{ backgroundColor: palette.surfaceMuted }}>
          <View className="pt-0.5">
            <Icon d={REVIEW_ICONS.quote} color={palette.textMuted} size={13} />
          </View>
          <Text className="flex-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.text }}>
            {request.remark}
          </Text>
        </View>
      ) : null}
      <View className="px-4 pb-2 pt-1.5">
        {request.items.map((item) => (
          <View
            key={`${item.type}:${item.instance_id ?? 'lead'}`}
            className="flex-row items-center justify-between gap-3 py-2.5"
          >
            <Text numberOfLines={1} style={{ color: palette.text }} className="flex-1 font-madefor-medium text-[13px]">
              {item.instance_title ? `${item.instance_title} · ${item.label}` : item.label}
            </Text>
            {item.revised ? (
              <ReviewTag tone="revised" />
            ) : (
              <Text className="font-madefor text-[11.5px]" style={{ color: palette.textMuted }}>
                In progress
              </Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

/** "Changes required | Approve" buttons and their sheets. */
export function ReviewActions({ leadId, docs }: { leadId: number; docs: ClientDocsSummary }) {
  const { palette } = useTheme();
  const [sheet, setSheet] = useState<'approve' | 'changes' | null>(null);
  if (!docs.review?.can_decide) return null;

  return (
    <>
      <View
        className="mt-5 overflow-hidden rounded-[24px] p-4"
        style={[cardShadow, { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }]}
      >
        <View className="mb-4 flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-2xl" style={{ backgroundColor: 'rgba(226,88,39,0.14)' }}>
            <Icon d={REVIEW_ICONS.sparkle} color={colors.secondary} size={20} />
          </View>
          <View className="flex-1">
            <Text style={{ color: palette.text }} className="font-sora-semibold text-[16px] tracking-[-0.2px]">
              {docs.review?.change_request ? 'Happy with the revisions?' : 'Happy with your designs?'}
            </Text>
            <Text className="mt-0.5 font-madefor text-[12.5px] leading-[17px]" style={{ color: palette.textMuted }}>
              Approve to move to technical checks, or tell us what to change.
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Approve designs"
          onPress={() => setSheet('approve')}
          className="h-[56px] flex-row items-center justify-center gap-3 rounded-2xl active:opacity-90"
          style={[{ backgroundColor: ACTION_COLORS.approve.bg }, actionShadow(ACTION_COLORS.approve.shadow)]}
        >
          <View className="h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}>
            <Icon d={REVIEW_ICONS.check} color="#FFFFFF" size={15} />
          </View>
          <Text className="font-madefor-semibold text-[16px] text-white">Approve designs</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Request changes"
          onPress={() => setSheet('changes')}
          className="mt-2.5 h-[52px] flex-row items-center justify-center gap-2.5 rounded-2xl border active:opacity-80"
          style={{ backgroundColor: ACTION_COLORS.changes.soft, borderColor: ACTION_COLORS.changes.border }}
        >
          <Icon d={REVIEW_ICONS.edit} color={ACTION_COLORS.changes.text} size={16} />
          <Text className="font-madefor-semibold text-[15px]" style={{ color: ACTION_COLORS.changes.text }}>
            Request changes
          </Text>
        </Pressable>
      </View>

      <ApproveSheet leadId={leadId} visible={sheet === 'approve'} onClose={() => setSheet(null)} />
      <ChangesSheet leadId={leadId} docs={docs} visible={sheet === 'changes'} onClose={() => setSheet(null)} />
    </>
  );
}

/** Floating bottom bar replacing the 4 navigation tabs on Client Docs & Approval. */
export function ReviewBottomBar({
  leadId,
  docs,
}: {
  leadId: number | undefined;
  docs: ClientDocsSummary | null | undefined;
}) {
  const insets = useSafeAreaInsets();
  const { isDark, palette } = useTheme();
  const [sheet, setSheet] = useState<'approve' | 'changes' | null>(null);

  if (!leadId || !docs?.review?.can_decide) return null;

  const barBg = isDark ? '#2B211C' : colors.background;

  return (
    <>
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: Math.max(insets.bottom, 12),
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 520,
            height: 66,
            flexDirection: 'row',
            padding: 6,
            gap: 6,
            borderRadius: 33,
            backgroundColor: barBg,
            borderWidth: 1,
            borderColor: isDark ? 'rgba(245, 239, 234, 0.16)' : palette.border,
            shadowColor: isDark ? '#000000' : colors.primary,
            shadowOpacity: isDark ? 0.42 : 0.16,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Request changes"
            onPress={() => setSheet('changes')}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-full border active:opacity-80"
            style={{
              backgroundColor: ACTION_COLORS.changes.soft,
              borderColor: ACTION_COLORS.changes.border,
            }}
          >
            <Icon d={REVIEW_ICONS.edit} color={ACTION_COLORS.changes.text} size={14} />
            <Text
              className="font-madefor-semibold text-[13.5px]"
              style={{ color: ACTION_COLORS.changes.text }}
              numberOfLines={1}
            >
              Request changes
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Approve designs"
            onPress={() => setSheet('approve')}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-full active:opacity-90"
            style={{ backgroundColor: ACTION_COLORS.approve.bg }}
          >
            <View
              className="h-6 w-6 items-center justify-center rounded-full"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
            >
              <Icon d={REVIEW_ICONS.check} color="#FFFFFF" size={13} />
            </View>
            <Text className="font-madefor-semibold text-[13.5px] text-white" numberOfLines={1}>
              Approve designs
            </Text>
          </Pressable>
        </View>
      </View>

      <ApproveSheet leadId={leadId} visible={sheet === 'approve'} onClose={() => setSheet(null)} />
      <ChangesSheet leadId={leadId} docs={docs} visible={sheet === 'changes'} onClose={() => setSheet(null)} />
    </>
  );
}

function ApproveSheet({ leadId, visible, onClose }: { leadId: number; visible: boolean; onClose: () => void }) {
  const [remark, setRemark] = useState('');
  const submit = useSubmitDesignReview(leadId);

  const close = () => {
    if (submit.isPending) return;
    submit.reset();
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Approve designs"
      subtitle="You confirm the presentation and all selections. Your project then moves to technical checks."
    >
      <FieldLabel optional>Remark</FieldLabel>
      <RemarkInput value={remark} onChange={setRemark} placeholder="Anything you would like your team to know?" />
      {submit.isError ? <ErrorNote text={designReviewError(submit.error)} /> : null}
      <PrimaryButton
        label="Approve designs"
        loading={submit.isPending}
        onPress={() =>
          submit.mutate(
            { decision: 'APPROVED', remark: remark.trim() || undefined },
            {
              onSuccess: () => {
                setRemark('');
                onClose();
              },
            },
          )
        }
      />
    </Sheet>
  );
}

type Choice = { type: DesignReviewItemType; instance_id: number | null };
const choiceKey = (c: Choice) => `${c.type}:${c.instance_id ?? 'lead'}`;

const SELECTION_CHOICES: { type: DesignReviewItemType; label: string; key: 'carcass' | 'shutter' | 'hardware' }[] = [
  { type: 'CARCASS', label: 'Carcass', key: 'carcass' },
  { type: 'SHUTTER', label: 'Shutter', key: 'shutter' },
  { type: 'HANDLES', label: 'Handles', key: 'hardware' },
];

function ChangesSheet({
  leadId,
  docs,
  visible,
  onClose,
}: {
  leadId: number;
  docs: ClientDocsSummary;
  visible: boolean;
  onClose: () => void;
}) {
  const { palette } = useTheme();
  const [selected, setSelected] = useState<Record<string, Choice>>({});
  const [remark, setRemark] = useState('');
  const [touched, setTouched] = useState(false);
  const submit = useSubmitDesignReview(leadId);

  const count = Object.keys(selected).length;
  const remarkOk = remark.trim().length > 0;

  const toggle = (choice: Choice) =>
    setSelected((prev) => {
      const next = { ...prev };
      const key = choiceKey(choice);
      if (next[key]) delete next[key];
      else next[key] = choice;
      return next;
    });

  const close = () => {
    if (submit.isPending) return;
    submit.reset();
    setTouched(false);
    onClose();
  };

  const onSubmit = () => {
    setTouched(true);
    if (!count || !remarkOk) return;
    submit.mutate(
      { decision: 'CHANGES_REQUIRED', remark: remark.trim(), items: Object.values(selected) },
      {
        onSuccess: () => {
          setSelected({});
          setRemark('');
          setTouched(false);
          onClose();
        },
      },
    );
  };

  const groups = useMemo(() => docs.instances, [docs.instances]);

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Request changes"
      subtitle="Select everything you would like changed and tell us what to update."
    >
      <FieldLabel>What needs changes?</FieldLabel>
      <View
        style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}
        className="overflow-hidden rounded-[20px]"
      >
        <CheckRow
          label="Presentation file"
          checked={!!selected['PRESENTATION:lead']}
          onPress={() => toggle({ type: 'PRESENTATION', instance_id: null })}
          last={groups.length === 0}
        />
        {groups.map((instance, index) => (
          <View key={instance.id ?? `lead-${index}`}>
            <Text
              className="px-4 pb-1 pt-3.5 font-madefor-medium text-[11px] uppercase tracking-[0.8px]"
              style={{ color: palette.textMuted, backgroundColor: palette.surfaceMuted }}
            >
              {instance.title}
            </Text>
            {SELECTION_CHOICES.map((choice, choiceIndex) => {
              const value = { type: choice.type, instance_id: instance.id };
              return (
                <CheckRow
                  key={choice.type}
                  label={choice.label}
                  hint={instance[choice.key]?.options.join(', ') || 'To be confirmed'}
                  checked={!!selected[choiceKey(value)]}
                  onPress={() => toggle(value)}
                  last={index === groups.length - 1 && choiceIndex === SELECTION_CHOICES.length - 1}
                />
              );
            })}
          </View>
        ))}
      </View>
      {touched && !count ? <ErrorNote text="Select at least one item." /> : null}

      <FieldLabel>Remark</FieldLabel>
      <RemarkInput
        value={remark}
        onChange={setRemark}
        placeholder="Describe the changes you would like, e.g. a different shutter colour."
      />
      {touched && !remarkOk ? <ErrorNote text="Please add a remark for your design team." /> : null}
      {submit.isError ? <ErrorNote text={designReviewError(submit.error)} /> : null}

      <PrimaryButton
        tone="changes"
        label={count ? `Request changes (${count})` : 'Request changes'}
        loading={submit.isPending}
        onPress={onSubmit}
      />
    </Sheet>
  );
}

function CheckRow({
  label,
  hint,
  checked,
  onPress,
  last,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onPress: () => void;
  last: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: palette.border }}
      className="flex-row items-center gap-3 px-4 py-3.5 active:opacity-70"
    >
      <View
        className="h-6 w-6 items-center justify-center rounded-lg border-2"
        style={{
          borderColor: checked ? colors.secondary : '#D8CEC9',
          backgroundColor: checked ? colors.secondary : '#FFFFFF',
        }}
      >
        {checked ? <Icon d={REVIEW_ICONS.check} color="#FFFFFF" size={13} /> : null}
      </View>
      <View className="flex-1">
        <Text style={{ color: palette.text }} className="font-madefor-semibold text-[14px]">{label}</Text>
        {hint ? (
          <Text numberOfLines={1} className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function FieldLabel({ children, optional }: { children: string; optional?: boolean }) {
  const { palette } = useTheme();
  return (
    <Text className="mb-2.5 mt-5 px-1 font-madefor-medium text-[12px] uppercase tracking-[1px]" style={{ color: palette.textMuted }}>
      {children}
      {optional ? <Text className="normal-case tracking-normal">{'  (optional)'}</Text> : null}
    </Text>
  );
}

function RemarkInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
}) {
  const { palette } = useTheme();
  return (
    <View
      style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}
      className="rounded-[20px] px-4 pb-2 pt-3"
    >
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={palette.textMuted}
        multiline
        maxLength={2000}
        className="min-h-[96px] font-madefor text-[15px] leading-[22px]"
        style={{ textAlignVertical: 'top', color: palette.text }}
        accessibilityLabel="Remark"
      />
      <Text className="self-end font-madefor text-[11px]" style={{ color: palette.textMuted }}>
        {`${value.length}/2000`}
      </Text>
    </View>
  );
}

function ErrorNote({ text }: { text: string }) {
  return (
    <Text className="mt-2 px-1 font-madefor-medium text-[12.5px]" style={{ color: '#B91C1C' }}>
      {text}
    </Text>
  );
}

function PrimaryButton({
  label,
  loading,
  onPress,
  tone = 'approve',
}: {
  label: string;
  loading: boolean;
  onPress: () => void;
  tone?: keyof typeof ACTION_COLORS;
}) {
  const palette = ACTION_COLORS[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: loading }}
      disabled={loading}
      onPress={onPress}
      className="mt-6 h-[54px] flex-row items-center justify-center gap-2 rounded-full active:opacity-85"
      style={{ backgroundColor: palette.bg, opacity: loading ? 0.7 : 1 }}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : null}
      <Text className="font-madefor-semibold text-[15px]" style={{ color: palette.fg }}>
        {label}
      </Text>
    </Pressable>
  );
}

function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: PropsWithChildren<{ visible: boolean; onClose: () => void; title: string; subtitle?: string }>) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (!visible) {
      setKeyboardHeight(0);
      return;
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      if (Platform.OS === 'android') {
        setKeyboardHeight(e.endCoordinates?.height ?? 0);
      }
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 60);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View
          className="flex-1 justify-end"
          style={Platform.OS === 'android' && keyboardHeight > 0 ? { paddingBottom: keyboardHeight } : undefined}
        >
          <Pressable
            className="absolute inset-0"
            style={{ backgroundColor: 'rgba(36,27,23,0.45)' }}
            onPress={onClose}
            accessibilityLabel="Close"
          />
          <View
            className="max-h-[90%] rounded-t-[32px] px-5 pt-3"
            style={{ backgroundColor: palette.background, paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          >
            <View style={{ backgroundColor: palette.border }} className="mb-4 h-1.5 w-11 self-center rounded-full" />
            <View className="mb-1 flex-row items-start justify-between gap-3">
              <View className="flex-1">
                <Text accessibilityRole="header" style={{ color: palette.text }} className="font-sora-semibold text-[22px] tracking-[-0.5px]">
                  {title}
                </Text>
                {subtitle ? (
                  <Text className="mt-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={8}
                style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}
                className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
              >
                <Icon d={REVIEW_ICONS.close} color={palette.primary} size={18} />
              </Pressable>
            </View>
            <ScrollView
              ref={scrollRef}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 8 }}
            >
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
