import { addDays, format, parseISO } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { type ReactNode, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import Reanimated, {
  FadeIn,
  FadeInLeft,
  FadeInRight,
  useAnimatedStyle,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  cIcons,
  pickedMedia,
  PrimaryButton,
  ScreenHeader,
  useAction,
} from '@/components/complaints';
import { body, muted } from '@/components/dashboard';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { formatDay } from '@/components/project-tracker';
import { BrandMark, cardShadow, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import { useComplaint, useComplaintActions, useComplaintProjects } from '@/lib/complaints';
import type { ComplaintMedia, ComplaintProject, Component } from '@/lib/complaints-mock';

// Raise a complaint in three short steps: what's wrong, show us, visit & review.
// Project and contact details come from the CRM and can't be edited.

const MAX_MEDIA = 5;
const MIN_DESCRIPTION = 10;
const STEPS = ['What’s wrong', 'Show us', 'Visit & review'] as const;

const gi = {
  door: 'M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.01',
  drop: 'M12 2.7 17.7 8.4a8 8 0 1 1-11.4 0z',
  handle: 'M4 12h3M17 12h3M7 9h10v6H7z',
  layers: 'M12 2 2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  box: 'M3 3h18v18H3zM3 9h18M9 21V9',
  basket: 'M3 8h18l-2 12H5zM8 8l4-5 4 5M9 13v3M15 13v3',
  kitchen: 'M4 3h16v18H4zM4 10h16M8 6h.01M8 14v3M16 14v3',
  pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  phone:
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z',
  edit: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
  chevronDown: 'm6 9 6 6 6-6',
};

/** Icon and a short hint for each category (the CRM's list; unknown ones get a default). */
function categoryLook(name: string) {
  const n = name.toLowerCase();
  if (n.includes('shutter') || n.includes('gap'))
    return { icon: gi.door, hint: 'Alignment, gaps, sagging' };
  if (n.includes('carcass'))
    return { icon: 'M4 4h16v16H4zM8 8h8v8H8z', hint: 'Something else' };
  if (n.includes('install'))
    return { icon: 'M3 7l4-4 14 14-4 4zM14 4l6 6M4 14l6 6', hint: 'Something else' };
  if (n.includes('align') || n.includes('adjust'))
    return { icon: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6', hint: 'Something else' };
  if (n.includes('hardware') || n.includes('hinge') || n.includes('channel'))
    return {
      icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
      hint: 'Something else',
    };
  if (n.includes('civil') || n.includes('site'))
    return { icon: 'M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M2 21h20', hint: 'Something else' };
  if (n.includes('water') || n.includes('moisture') || n.includes('swell'))
    return { icon: gi.drop, hint: 'Swelling, moisture marks' };
  if (n.includes('handle') || n.includes('accessor'))
    return { icon: gi.basket, hint: 'Handles, baskets, fittings' };
  if (n.includes('finish') || n.includes('surface') || n.includes('laminate'))
    return { icon: 'M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7', hint: 'Peeling, scratches, chips' };
  if (n.includes('light') || n.includes('profile'))
    return { icon: cIcons.lightbulb, hint: 'LED, profiles, wiring' };
  return { icon: gi.dots, hint: 'Something else' };
}

const PARTS: { key: Component; icon: string; hint: string }[] = [
  { key: 'Shutter', icon: gi.door, hint: 'Doors & fronts' },
  { key: 'Carcass', icon: gi.box, hint: 'Body & panels' },
  { key: 'Hardware', icon: cIcons.wrench, hint: 'Hinges & channels' },
  { key: 'Accessory', icon: gi.basket, hint: 'Baskets & fittings' },
];

const productIcon = (p: string) =>
  /kitchen/i.test(p) ? gi.kitchen : /wardrobe|loft/i.test(p) ? gi.door : icons.armchair;

export default function NewComplaintScreen() {
  const padding = useTabScreenPadding();
  const insets = useSafeAreaInsets();
  const { projects, loading: projectsLoading, error: projectsError } = useComplaintProjects();
  const actions = useComplaintActions();
  const [submitting, runSubmit] = useAction();
  const { isDark, palette } = useTheme();
  const scroll = useRef<KeyboardAwareScrollViewRef>(null);

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [createdId, setCreatedId] = useState<number | null>(null);

  const [leadId, setLeadId] = useState<number | undefined>(undefined);
  // The first eligible booking until the client picks another.
  const project = projects.find((p) => p.lead_id === leadId) ?? projects[0];
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [product, setProduct] = useState<{ id: number; name: string } | null>(null);
  const [component, setComponent] = useState<Component | null>(null);
  const [description, setDescription] = useState('');
  const [media, setMedia] = useState<ComplaintMedia[]>([]);
  const [visitDate, setVisitDate] = useState<string | null>(null);
  const [remarks, setRemarks] = useState('');
  const [altMobile, setAltMobile] = useState('');

  const hasPhoto = media.some((m) => m.kind === 'photo');
  const altInvalid = altMobile.trim() !== '' && altMobile.replace(/\D/g, '').length < 10;
  const canContinue = [
    categories.length > 0,
    hasPhoto && description.trim().length >= MIN_DESCRIPTION,
    !altInvalid,
  ][step];

  const goTo = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const back = () => {
    if (step > 0) goTo(step - 1);
    else if (router.canGoBack()) router.back();
    else router.replace('/home/complaints');
  };

  const submit = () => {
    if (!project || categories.length === 0) return;
    void runSubmit(async () => {
      const created = await actions.create({
        lead_id: project.lead_id,
        category_id: categories[0].id,
        category: categories.map((c) => c.name).join(', '),
        instance_id: product?.id ?? null,
        product: product?.name ?? null,
        component,
        description: description.trim(),
        remarks: remarks.trim() || null,
        preferred_visit_date: visitDate,
        alternate_mobile: altMobile.trim() || null,
        media,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCreatedId(created.id);
    });
  };

  if (createdId !== null) return <Submitted id={createdId} />;

  if (!project && projectsLoading) {
    return (
      <View
        className="flex-1 px-5"
        style={{ paddingTop: insets.top + 14, backgroundColor: palette.background }}
      >
        <ScreenHeader title="Raise a complaint" onBack={back} />
        <ActivityIndicator className="mt-10" color={colors.secondary} />
      </View>
    );
  }

  if (!project) {
    return (
      <View
        className="flex-1 px-5"
        style={{ paddingTop: insets.top + 14, backgroundColor: palette.background }}
      >
        <ScreenHeader title="Raise a complaint" onBack={back} />
        <Text className="mt-10 text-center font-madefor text-[15px]" style={{ color: palette.textMuted }}>
          {projectsError ?? 'You can raise a complaint once your project has been delivered.'}
        </Text>
      </View>
    );
  }

  const entering = (direction === 1 ? FadeInRight : FadeInLeft).duration(260);

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <KeyboardAwareScrollView
        {...tabScrollProps}
        ref={scroll}
        bottomOffset={24}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...padding, paddingHorizontal: 20, flexGrow: 1 }}
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          <ScreenHeader
            title="Raise a complaint"
            subtitle={`Step ${step + 1} of 3 · ${STEPS[step]}`}
            onBack={back}
          />
          <Progress step={step} />

          <Reanimated.View key={step} entering={entering}>
            {step === 0 ? (
              <>
                <Heading
                  title="What’s wrong?"
                  subtitle="Pick one or more options closest to your issue."
                />
                {projects.length > 1 ? (
                  <ProjectPicker
                    projects={projects}
                    value={project.lead_id}
                    onChange={(id) => {
                      setLeadId(id);
                      setProduct(null);
                      setCategories([]);
                    }}
                  />
                ) : null}
                <View className="flex-row flex-wrap justify-between gap-y-3">
                  {project.categories.map((c) => {
                    const look = categoryLook(c.name);
                    return (
                      <Tile
                        key={c.id}
                        title={c.name}
                        hint={look.hint}
                        icon={look.icon}
                        selected={categories.some((x) => x.id === c.id)}
                        onPress={() =>
                          setCategories((prev) =>
                            prev.some((x) => x.id === c.id)
                              ? prev.filter((x) => x.id !== c.id)
                              : [...prev, c],
                          )
                        }
                      />
                    );
                  })}
                </View>

                {project.products.length ? <SubHeading>Which product?</SubHeading> : null}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10 }}
                >
                  {project.products.map((p) => {
                    const active = product?.id === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => setProduct(active ? null : p)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                        className="w-[132px] rounded-[20px] border-[1.5px] p-3.5"
                        style={{
                          borderColor: active ? colors.secondary : palette.border,
                          backgroundColor: active
                            ? isDark
                              ? 'rgba(226,88,39,0.16)'
                              : '#FFF4EE'
                            : palette.surface,
                        }}
                      >
                        <View
                          className="h-10 w-10 items-center justify-center rounded-[12px]"
                          style={{
                            backgroundColor: active ? colors.secondary : palette.surfaceMuted,
                          }}
                        >
                          <Icon
                            d={productIcon(`${p.type} ${p.name}`)}
                            color={active ? '#FFFFFF' : palette.primary}
                            size={20}
                          />
                        </View>
                        <Text
                          numberOfLines={2}
                          style={{ color: palette.text }}
                          className="mt-3 font-sora-semibold text-[13px] leading-[17px]"
                        >
                          {p.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <SubHeading>Which part?</SubHeading>
                <View className="flex-row gap-2">
                  {PARTS.map((p) => {
                    const active = component === p.key;
                    return (
                      <Pressable
                        key={p.key}
                        onPress={() => setComponent(active ? null : p.key)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`${p.key}, ${p.hint}`}
                        className="flex-1 items-center rounded-[18px] border-[1.5px] px-1 py-3"
                        style={{
                          borderColor: active ? colors.secondary : palette.border,
                          backgroundColor: active
                            ? isDark
                              ? 'rgba(226,88,39,0.16)'
                              : '#FFF4EE'
                            : palette.surface,
                        }}
                      >
                        <Icon
                          d={p.icon}
                          color={active ? colors.secondary : palette.primary}
                          size={22}
                        />
                        <Text className="mt-1.5 font-madefor-semibold text-[12px]" style={{ color: palette.text }}>
                          {p.key}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text className="mt-2 px-1 font-madefor text-[12px]" style={{ color: muted }}>
                  Not sure? Leave it — our team will check.
                </Text>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <Heading
                  title="Show us the issue"
                  subtitle="Photos help us understand the problem without asking you again."
                />
                <PhotoArea media={media} onChange={setMedia} />
                <View
                  className="mt-3 flex-row items-start gap-2.5 rounded-[16px] px-3.5 py-3"
                  style={{ backgroundColor: isDark ? 'rgba(245,158,11,0.14)' : '#FFF8E6' }}
                >
                  <Icon d={cIcons.lightbulb} color={isDark ? '#FBBF24' : '#B45309'} size={16} />
                  <Text
                    className="flex-1 font-madefor text-[12px] leading-[17px]"
                    style={{ color: isDark ? '#FDE68A' : '#92400E' }}
                  >
                    Add one wide photo showing where it is, and one close-up of the issue. Short
                    videos work too.
                  </Text>
                </View>

                <SubHeading>Describe the issue</SubHeading>
                <View
                  className="rounded-[20px] border px-4 pb-2 pt-3"
                  style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
                >
                  <TextInput
                    value={description}
                    onChangeText={setDescription}
                    placeholder="What’s wrong, where exactly, and since when?"
                    placeholderTextColor={palette.textMuted}
                    multiline
                    maxLength={2000}
                    className="min-h-[120px] font-madefor text-[15px] leading-[22px]"
                    style={{ textAlignVertical: 'top', color: palette.text }}
                    accessibilityLabel="Describe the issue"
                  />
                  <Text className="self-end font-madefor text-[11px]" style={{ color: palette.textMuted }}>
                    {description.trim().length < MIN_DESCRIPTION
                      ? `${MIN_DESCRIPTION - description.trim().length} more characters`
                      : `${description.length}/2000`}
                  </Text>
                </View>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <Heading
                  title="Almost done"
                  subtitle="Pick a visit date if you have one in mind, then check the details."
                />

                <SubHeading>Preferred visit date</SubHeading>
                <DateStrip value={visitDate} onChange={setVisitDate} />

                <SubHeading>Your details</SubHeading>
                <DetailsCard
                  project={project}
                  altMobile={altMobile}
                  onAltMobile={setAltMobile}
                  altInvalid={altInvalid}
                />

                <SubHeading>Anything else? (optional)</SubHeading>
                <TextInput
                  value={remarks}
                  onChangeText={setRemarks}
                  placeholder="Best time to visit, gate pass, parking…"
                  placeholderTextColor={palette.textMuted}
                  multiline
                  maxLength={1000}
                  className="min-h-[80px] rounded-[18px] border px-4 py-3 font-madefor text-[15px]"
                  style={{
                    textAlignVertical: 'top',
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    color: palette.text,
                  }}
                  accessibilityLabel="Additional remarks"
                />

                <SubHeading>Summary</SubHeading>
                <Summary
                  category={categories.map((c) => c.name).join(', ') || null}
                  product={product?.name ?? null}
                  component={component}
                  description={description}
                  media={media}
                  visitDate={visitDate}
                  onEdit={goTo}
                />
              </>
            ) : null}
          </Reanimated.View>

          <View className="mt-6 flex-row items-center gap-3">
            {step > 0 ? (
              <Pressable
                onPress={back}
                accessibilityRole="button"
                accessibilityLabel="Previous step"
                style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                className="h-[52px] w-[52px] items-center justify-center rounded-full border active:opacity-70"
              >
                <Icon d={icons.chevronLeft} color={palette.primary} size={20} />
              </Pressable>
            ) : null}
            <PrimaryButton
              flex
              label={step < 2 ? 'Continue' : 'Submit complaint'}
              busy={submitting}
              disabled={!canContinue}
              onPress={() => (step < 2 ? goTo(step + 1) : submit())}
            />
          </View>
          {!canContinue ? (
            <Text className="mt-2 text-center font-madefor text-[12px]" style={{ color: muted }}>
              {step === 0
                ? 'Choose what the issue is about to continue'
                : step === 1
                  ? !hasPhoto
                    ? 'Add at least one photo to continue'
                    : 'Describe the issue in a sentence to continue'
                  : 'Check the alternate mobile number'}
            </Text>
          ) : null}

          <BrandMark />
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

/* --------------------------------- Pieces --------------------------------- */

function Progress({ step }: { step: number }) {
  return (
    <View className="mb-6 flex-row gap-1.5" accessibilityLabel={`Step ${step + 1} of 3`}>
      {STEPS.map((s, i) => (
        <Segment key={s} filled={i <= step} />
      ))}
    </View>
  );
}

function Segment({ filled }: { filled: boolean }) {
  const style = useAnimatedStyle(() => ({
    width: withTiming(filled ? '100%' : '0%', { duration: 320 }),
  }));
  return (
    <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-primary/10">
      <Reanimated.View
        className="h-full rounded-full"
        style={[{ backgroundColor: colors.secondary }, style]}
      />
    </View>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  const { palette } = useTheme();
  return (
    <View className="mb-5 px-1">
      <Text className="font-sora-semibold text-[22px] tracking-[-0.5px]" style={{ color: palette.text }}>
        {title}
      </Text>
      <Text className="mt-1 font-madefor text-[14px] leading-[20px]" style={{ color: palette.textMuted }}>
        {subtitle}
      </Text>
    </View>
  );
}

function SubHeading({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <Text className="mb-3 mt-7 px-1 font-sora-semibold text-[15px]" style={{ color: palette.text }}>
      {children}
    </Text>
  );
}

function Tile({
  title,
  hint,
  icon,
  selected,
  onPress,
}: {
  title: string;
  hint: string;
  icon: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { isDark, palette } = useTheme();
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}, ${hint}`}
      className="w-[48.5%] rounded-[22px] border-[1.5px] p-4"
      style={[
        selected ? undefined : cardShadow,
        {
          borderColor: selected ? colors.secondary : palette.border,
          backgroundColor: selected
            ? isDark
              ? 'rgba(226,88,39,0.16)'
              : '#FFF4EE'
            : palette.surface,
        },
      ]}
    >
      <View className="flex-row items-start justify-between">
        <View
          className="h-11 w-11 items-center justify-center rounded-[14px]"
          style={{ backgroundColor: selected ? colors.secondary : 'rgba(226,88,39,0.1)' }}
        >
          <Icon d={icon} color={selected ? '#FFFFFF' : colors.secondary} size={21} />
        </View>
        {selected ? (
          <Reanimated.View
            entering={ZoomIn.duration(180)}
            style={{
              width: 24,
              height: 24,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.secondary,
            }}
          >
            <Icon d={cIcons.check} color="#FFFFFF" size={13} />
          </Reanimated.View>
        ) : null}
      </View>
      <Text
        numberOfLines={2}
        style={{ color: palette.text }}
        className="mt-3 font-sora-semibold text-[14px] leading-[18px]"
      >
        {title}
      </Text>
      <Text numberOfLines={1} className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
        {hint}
      </Text>
    </Pressable>
  );
}

function ProjectPicker({
  projects,
  value,
  onChange,
}: {
  projects: ComplaintProject[];
  value: number | undefined;
  onChange: (id: number) => void;
}) {
  const { palette, isDark } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
      className="mb-5"
    >
      {projects.map((p) => {
        const active = p.lead_id === value;
        return (
          <Pressable
            key={p.lead_id}
            onPress={() => onChange(p.lead_id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={{
              backgroundColor: active ? palette.primary : palette.surface,
              borderWidth: active ? 0 : 1,
              borderColor: palette.border,
            }}
            className="rounded-full px-4 py-2.5"
          >
            <Text
              style={{ color: active ? (isDark ? '#171210' : '#FFFFFF') : palette.text }}
              className="font-madefor-semibold text-[13px]"
            >
              {p.project_name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Big photo area: two large buttons when empty, a grid once photos are added. */
function PhotoArea({
  media,
  onChange,
}: {
  media: ComplaintMedia[];
  onChange: (m: ComplaintMedia[]) => void;
}) {
  const { palette, isDark } = useTheme();
  const add = async (camera: boolean) => {
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    }
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images', 'videos'],
      quality: 0.8,
      videoMaxDuration: 60,
      ...(camera
        ? {}
        : { allowsMultipleSelection: true, selectionLimit: MAX_MEDIA - media.length }),
    };
    const res = camera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled) return;
    onChange([...media, ...res.assets.map(pickedMedia)].slice(0, MAX_MEDIA));
  };

  if (!media.length) {
    return (
      <View
        className="rounded-[26px] border-[1.5px] border-dashed border-secondary/40 p-5"
        style={{ backgroundColor: isDark ? palette.surfaceMuted : '#FFF8F4' }}
      >
        <View className="items-center">
          <View className="h-16 w-16 items-center justify-center rounded-full bg-secondary/15">
            <Icon d={cIcons.camera} color={colors.secondary} size={28} />
          </View>
          <Text style={{ color: palette.text }} className="mt-3 font-sora-semibold text-[16px]">
            Add photos or videos
          </Text>
          <Text className="mt-1 text-center font-madefor text-[13px]" style={{ color: palette.textMuted }}>
            {`At least 1 photo · up to ${MAX_MEDIA} files`}
          </Text>
        </View>
        <View className="mt-5 flex-row gap-2.5">
          <BigButton
            icon={cIcons.camera}
            label="Take photo"
            primary
            onPress={() => void add(true)}
          />
          <BigButton icon={cIcons.image} label="Gallery" onPress={() => void add(false)} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <View className="flex-row flex-wrap gap-2.5">
        {media.map((m, i) => (
          <Reanimated.View
            key={m.id}
            entering={FadeIn.duration(200)}
            style={{
              width: '31.5%',
              aspectRatio: 1,
              borderRadius: 18,
              overflow: 'hidden',
              backgroundColor: 'rgba(73,54,48,0.1)',
            }}
          >
            <Image source={m.source} contentFit="cover" style={{ flex: 1 }} accessible={false} />
            {m.kind === 'video' ? (
              <View className="absolute inset-0 items-center justify-center bg-black/30">
                <Icon d={cIcons.play} color="#FFFFFF" size={24} />
              </View>
            ) : null}
            {i === 0 ? (
              <View className="absolute bottom-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5">
                <Text className="font-madefor-semibold text-[10px] text-white">Cover</Text>
              </View>
            ) : null}
            <Pressable
              onPress={() => onChange(media.filter((x) => x.id !== m.id))}
              accessibilityRole="button"
              accessibilityLabel="Remove"
              hitSlop={6}
              className="absolute right-1.5 top-1.5 h-7 w-7 items-center justify-center rounded-full bg-black/55"
            >
              <Icon d={cIcons.close} color="#FFFFFF" size={13} />
            </Pressable>
          </Reanimated.View>
        ))}
        {media.length < MAX_MEDIA ? (
          <View style={{ width: '31.5%', aspectRatio: 1 }} className="gap-2">
            <Pressable
              onPress={() => void add(true)}
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              className="flex-1 items-center justify-center rounded-[16px] bg-secondary active:opacity-85"
            >
              <Icon d={cIcons.camera} color="#FFFFFF" size={20} />
            </Pressable>
            <Pressable
              onPress={() => void add(false)}
              accessibilityRole="button"
              accessibilityLabel="Choose from gallery"
              style={{
                backgroundColor: palette.surface,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: palette.border,
              }}
              className="flex-1 items-center justify-center rounded-[16px]"
            >
              <Icon d={cIcons.image} color={palette.primary} size={20} />
            </Pressable>
          </View>
        ) : null}
      </View>
      <Text className="mt-2 px-1 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
        {`${media.length} of ${MAX_MEDIA} added`}
      </Text>
    </View>
  );
}

function BigButton({
  icon,
  label,
  onPress,
  primary = false,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={
        primary
          ? undefined
          : { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }
      }
      className={`min-h-[52px] flex-1 flex-row items-center justify-center gap-2 rounded-full active:opacity-85 ${
        primary ? 'bg-secondary' : ''
      }`}
    >
      <Icon d={icon} color={primary ? '#FFFFFF' : palette.primary} size={18} />
      <Text
        className="font-sora-semibold text-[14px]"
        style={{ color: primary ? '#FFFFFF' : palette.text }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** "No preference", then the next 14 days from tomorrow. */
function DateStrip({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  const { palette } = useTheme();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => {
    const base = value ? parseISO(value) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const days = Array.from({ length: 31 }, (_, i) => addDays(new Date(), i + 1));
  const inStrip = value ? days.some((d) => format(d, 'yyyy-MM-dd') === value) : true;
  const customSelected = Boolean(value && !inStrip);

  const today = new Date();
  const todayKey = format(today, 'yyyy-MM-dd');
  const minMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const maxMonth = new Date(today.getFullYear(), today.getMonth() + 6, 1);
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const canPrev = year > minMonth.getFullYear() || month > minMonth.getMonth();
  const canNext =
    year < maxMonth.getFullYear() ||
    (year === maxMonth.getFullYear() && month < maxMonth.getMonth());
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const calendarCells: (Date | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];
  return (
    <>
      <View className="mb-2 flex-row justify-end">
        <Pressable onPress={() => setPickerOpen(true)} hitSlop={8} className="active:opacity-70">
          <Text className="font-sora-semibold text-[12px] text-secondary">
            {customSelected && value
              ? `Select date (${format(parseISO(value), 'd MMM')})`
              : 'Select date'}
          </Text>
        </Pressable>
      </View>
      <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      <Pressable
        onPress={() => onChange(null)}
        accessibilityRole="radio"
        accessibilityState={{ selected: value === null }}
        className="h-[78px] w-[78px] items-center justify-center rounded-[20px] border-[1.5px] px-2"
        style={{
          borderColor: value === null ? colors.secondary : palette.border,
          backgroundColor: value === null ? colors.secondary : palette.surface,
        }}
      >
        <Text
          className="text-center font-madefor-semibold text-[12px] leading-[16px]"
          style={{ color: value === null ? '#FFFFFF' : palette.text }}
        >
          No preference
        </Text>
      </Pressable>
      {days.map((d) => {
        const key = format(d, 'yyyy-MM-dd');
        const active = key === value;
        const sunday = d.getDay() === 0;
        return (
          <Pressable
            key={key}
            disabled={sunday}
            onPress={() => onChange(active ? null : key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={format(d, 'EEEE d MMMM')}
            className="h-[78px] w-[60px] items-center justify-center rounded-[20px] border-[1.5px]"
            style={{
              borderColor: active ? colors.secondary : palette.border,
              backgroundColor: active ? colors.secondary : palette.surface,
              opacity: sunday && !active ? 0.5 : 1,
            }}
          >
            <Text
              className="font-madefor-medium text-[11px] uppercase"
              style={{ color: active ? 'rgba(255,255,255,0.8)' : palette.textMuted }}
            >
              {format(d, 'EEE')}
            </Text>
            <Text
              className="font-sora-semibold text-[21px]"
              style={{ color: active ? '#FFFFFF' : palette.text }}
            >
              {format(d, 'd')}
            </Text>
            <Text
              className="font-madefor text-[10px]"
              style={{ color: active ? 'rgba(255,255,255,0.8)' : palette.textMuted }}
            >
              {format(d, 'MMM')}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
    <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
      <Pressable
        onPress={() => setPickerOpen(false)}
        className="flex-1 items-center justify-center bg-black/40 px-5"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-[340px] rounded-[24px] bg-white p-5"
        >
          <View className="mb-4 flex-row items-center justify-between">
            <Pressable
              disabled={!canPrev}
              onPress={() => setViewMonth(new Date(year, month - 1, 1))}
              hitSlop={10}
              className="h-8 w-8 items-center justify-center rounded-full active:bg-primary/5"
              style={{ opacity: canPrev ? 1 : 0.25 }}
            >
              <Text className="font-sora-semibold text-[16px] text-primary">‹</Text>
            </Pressable>
            <Text className="font-sora-semibold text-[15px] text-primary">
              {format(viewMonth, 'MMMM yyyy')}
            </Text>
            <Pressable
              disabled={!canNext}
              onPress={() => setViewMonth(new Date(year, month + 1, 1))}
              hitSlop={10}
              className="h-8 w-8 items-center justify-center rounded-full active:bg-primary/5"
              style={{ opacity: canNext ? 1 : 0.25 }}
            >
              <Text className="font-sora-semibold text-[16px] text-primary">›</Text>
            </Pressable>
          </View>

          <View className="mb-2 flex-row border-b border-primary/10 pb-2">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
              <Text
                key={w}
                className="w-[14.28%] text-center font-madefor-medium text-[12px] text-primary/55"
              >
                {w}
              </Text>
            ))}
          </View>

          <View className="flex-row flex-wrap">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <View key={`empty-${idx}`} className="h-10 w-[14.28%]" />;
              }
              const key = format(cell, 'yyyy-MM-dd');
              const isDisabled = key <= todayKey || cell.getDay() === 0;
              const isToday = key === todayKey;
              const isSelected = key === value;
              return (
                <View key={key} className="h-10 w-[14.28%] items-center justify-center">
                  <Pressable
                    disabled={isDisabled}
                    onPress={() => {
                      onChange(key);
                      setPickerOpen(false);
                    }}
                    className="h-9 w-9 items-center justify-center rounded-[10px]"
                    style={{
                      backgroundColor: isSelected ? colors.primary : 'transparent',
                      borderWidth: isToday && !isSelected ? 1 : 0,
                      borderColor: colors.primary,
                    }}
                  >
                    <Text
                      className="font-madefor-medium text-[13px]"
                      style={{
                        color: isSelected
                          ? '#FFFFFF'
                          : isDisabled
                            ? 'rgba(73,54,48,0.28)'
                            : colors.primary,
                      }}
                    >
                      {cell.getDate()}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View className="mt-3 flex-row items-center justify-between border-t border-primary/10 pt-3">
            <Pressable
              onPress={() => {
                onChange(null);
                setPickerOpen(false);
              }}
              hitSlop={8}
            >
              <Text className="font-madefor-medium text-[13px] text-primary/60">Clear</Text>
            </Pressable>
            <Pressable
              onPress={() => setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
              hitSlop={8}
            >
              <Text className="font-sora-semibold text-[13px] text-primary">Today</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
    </>
  );
}

/** Contact details from the CRM, with the editable alternate number. */
function DetailsCard({
  project,
  altMobile,
  onAltMobile,
  altInvalid,
}: {
  project: ComplaintProject;
  altMobile: string;
  onAltMobile: (v: string) => void;
  altInvalid: boolean;
}) {
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View
      className="overflow-hidden rounded-[22px] border"
      style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <View className="p-4">
        <Row
          icon={cIcons.user}
          title={project.client_name}
          sub={`${project.project_name} · ${project.lead_code}`}
        />
        <Row icon={gi.phone} title={project.mobile} sub={project.email} />
        <Row icon={gi.pin} title={project.site_address} />
        {open ? (
          <View className="mb-1 flex-row gap-3 rounded-[14px] bg-primary/[0.04] p-3">
            <Mini label="Usable handover" value={formatDay(project.usable_handover)} />
            <Mini label="Final handover" value={formatDay(project.final_handover)} />
          </View>
        ) : null}
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          className="mt-1 flex-row items-center gap-1 self-start"
        >
          <Text className="font-madefor-semibold text-[12px] text-secondary">
            {open ? 'Show less' : 'Handover dates'}
          </Text>
          <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
            <Icon d={gi.chevronDown} color={colors.secondary} size={14} />
          </View>
        </Pressable>
      </View>
      <View
        className="p-4"
        style={{
          borderTopWidth: 1,
          borderTopColor: palette.border,
          backgroundColor: palette.surfaceMuted,
        }}
      >
        <Text className="mb-2 font-madefor-medium text-[12px]" style={{ color: palette.textMuted }}>
          Alternate mobile for the visit (optional)
        </Text>
        <TextInput
          value={altMobile}
          onChangeText={onAltMobile}
          placeholder="e.g. 98200 12345"
          placeholderTextColor={palette.textMuted}
          keyboardType="phone-pad"
          maxLength={16}
          className="min-h-12 rounded-[14px] border px-4 font-madefor text-[15px]"
          style={{
            backgroundColor: palette.surface,
            color: palette.text,
            borderColor: altInvalid ? '#DC2626' : palette.border,
          }}
          accessibilityLabel="Alternate mobile"
        />
        {altInvalid ? (
          <Text className="mt-1.5 font-madefor text-[12px]" style={{ color: '#B91C1C' }}>
            Enter a valid 10-digit number.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Row({ icon, title, sub }: { icon: string; title: string; sub?: string }) {
  const { palette } = useTheme();
  return (
    <View className="mb-3 flex-row items-start gap-3">
      <View
        className="mt-0.5 h-8 w-8 items-center justify-center rounded-full"
        style={{ backgroundColor: palette.surfaceMuted }}
      >
        <Icon d={icon} color={palette.primary} size={15} />
      </View>
      <View className="flex-1">
        <Text className="font-madefor-semibold text-[14px] leading-[19px]" style={{ color: palette.text }}>
          {title}
        </Text>
        {sub ? (
          <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Mini({ label, value }: { label: string; value: string | null }) {
  const { palette } = useTheme();
  return (
    <View className="flex-1">
      <Text className="font-madefor text-[11px]" style={{ color: palette.textMuted }}>
        {label}
      </Text>
      <Text className="mt-0.5 font-madefor-semibold text-[13px]" style={{ color: palette.text }}>
        {value ?? '—'}
      </Text>
    </View>
  );
}

function Summary({
  category,
  product,
  component,
  description,
  media,
  visitDate,
  onEdit,
}: {
  category: string | null;
  product: string | null;
  component: Component | null;
  description: string;
  media: ComplaintMedia[];
  visitDate: string | null;
  onEdit: (step: number) => void;
}) {
  const { palette } = useTheme();
  return (
    <View
      className="rounded-[22px] border p-4"
      style={[cardShadow, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <SummaryRow
        label="Issue"
        value={[category, [product, component].filter(Boolean).join(' · ')]
          .filter(Boolean)
          .join('\n')}
        onEdit={() => onEdit(0)}
      />
      <SummaryRow label="Description" value={description.trim()} onEdit={() => onEdit(1)}>
        <View className="mt-2.5 flex-row gap-1.5">
          {media.map((m) => (
            <View key={m.id} className="h-11 w-11 overflow-hidden rounded-[10px] bg-primary/10">
              <Image source={m.source} contentFit="cover" style={{ flex: 1 }} accessible={false} />
            </View>
          ))}
        </View>
      </SummaryRow>
      <SummaryRow
        label="Preferred visit"
        value={visitDate ? format(parseISO(visitDate), 'EEEE, d MMM') : 'No preference'}
        last
      />
    </View>
  );
}

function SummaryRow({
  label,
  value,
  onEdit,
  last = false,
  children,
}: {
  label: string;
  value: string;
  onEdit?: () => void;
  last?: boolean;
  children?: ReactNode;
}) {
  const { palette } = useTheme();
  return (
    <View
      className={last ? '' : 'mb-3.5 pb-3.5'}
      style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: palette.border }}
    >
      <View className="flex-row items-center justify-between">
        <Text
          className="font-madefor-medium text-[11px] uppercase tracking-[1px]"
          style={{ color: palette.textMuted }}
        >
          {label}
        </Text>
        {onEdit ? (
          <Pressable
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${label}`}
            hitSlop={8}
            className="flex-row items-center gap-1"
          >
            <Icon d={gi.edit} color={colors.secondary} size={13} />
            <Text className="font-madefor-semibold text-[12px] text-secondary">Edit</Text>
          </Pressable>
        ) : null}
      </View>
      <Text
        numberOfLines={4}
        style={{ color: palette.text }}
        className="mt-1 font-madefor-medium text-[14px] leading-[20px]"
      >
        {value}
      </Text>
      {children}
    </View>
  );
}

/* --------------------------------- Success -------------------------------- */

const NEXT_STEPS = [
  { icon: cIcons.doc, title: 'Our team reviews it', sub: 'Usually within one working day' },
  {
    icon: cIcons.calendar,
    title: 'We plan a visit if needed',
    sub: 'You’ll be told the date, and any charges first',
  },
  { icon: cIcons.check, title: 'We fix it and check with you', sub: 'Track every step in the app' },
];

function Submitted({ id }: { id: number }) {
  const insets = useSafeAreaInsets();
  const { palette, isDark } = useTheme();
  const { complaint } = useComplaint(id);

  return (
    <View
      className="flex-1 px-6"
      style={{
        backgroundColor: palette.background,
        paddingTop: insets.top + 40,
        paddingBottom: insets.bottom + 24,
      }}
    >
      <View className="mx-auto w-full max-w-[520px] flex-1">
        <View className="items-center">
          <Reanimated.View
            entering={ZoomIn.springify().damping(12)}
            style={{
              width: 96,
              height: 96,
              borderRadius: 48,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isDark ? 'rgba(34,197,94,0.18)' : '#DCFCE7',
            }}
          >
            <View className="h-16 w-16 items-center justify-center rounded-full bg-[#22C55E]">
              <Icon d={cIcons.check} color="#FFFFFF" size={32} />
            </View>
          </Reanimated.View>
          <Text style={{ color: palette.text }} className="mt-6 text-center font-sora-semibold text-[24px] tracking-[-0.6px]">
            Complaint registered
          </Text>
          {complaint ? (
            <View style={{ backgroundColor: palette.chipBg }} className="mt-3 rounded-full px-4 py-1.5">
              <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px] tracking-[0.5px]">
                {complaint.code}
              </Text>
            </View>
          ) : null}
          <Text
            className="mt-3 text-center font-madefor text-[14px] leading-[21px]"
            style={{ color: palette.textMuted }}
          >
            We’ve received your complaint and will notify you at every update.
          </Text>
        </View>

        <Reanimated.View
          entering={FadeIn.delay(250).duration(300)}
          style={[
            cardShadow,
            {
              marginTop: 32,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: palette.border,
              backgroundColor: palette.surface,
              padding: 20,
            },
          ]}
        >
          <Text
            className="mb-4 font-madefor-medium text-[12px] uppercase tracking-[1px]"
            style={{ color: palette.textMuted }}
          >
            What happens next
          </Text>
          {NEXT_STEPS.map((n, i) => (
            <View
              key={n.title}
              className={`flex-row gap-3.5 ${i < NEXT_STEPS.length - 1 ? 'mb-4' : ''}`}
            >
              <View className="h-9 w-9 items-center justify-center rounded-full bg-secondary/10">
                <Icon d={n.icon} color={colors.secondary} size={17} />
              </View>
              <View className="flex-1">
                <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">{n.title}</Text>
                <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                  {n.sub}
                </Text>
              </View>
            </View>
          ))}
        </Reanimated.View>

        <View className="mt-auto gap-3 pt-8">
          <View className="flex-row">
            <PrimaryButton
              flex
              label="Track my complaint"
              onPress={() =>
                router.replace({ pathname: '/home/complaints/[id]', params: { id: String(id) } })
              }
            />
          </View>
          <Pressable
            onPress={() => router.dismissTo('/home')}
            accessibilityRole="button"
            style={{ borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface }}
            className="min-h-[52px] items-center justify-center rounded-full active:opacity-70"
          >
            <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">Back to home</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
