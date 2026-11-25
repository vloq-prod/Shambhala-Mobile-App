import type { PropsWithChildren } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { body, dashIcons, muted, TeamRow } from '@/components/dashboard';
import { Icon } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import type { DashboardData } from '@/lib/dashboard-api';

// Bottom sheets opened from the Home dashboard.

export type SheetKey = 'team';

function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: PropsWithChildren<{ visible: boolean; onClose: () => void; title: string; subtitle?: string }>) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end">
        <Pressable
          className="absolute inset-0"
          style={{ backgroundColor: 'rgba(36,27,23,0.45)' }}
          onPress={onClose}
          accessibilityLabel="Close"
        />
        <View
          className="max-h-[88%] rounded-t-[32px] px-5 pt-3"
          style={{ backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) + 8 }}
        >
          <View className="mb-4 h-1.5 w-11 self-center rounded-full bg-primary/15" />
          <View className="mb-2 flex-row items-start justify-between gap-3">
            <View className="flex-1">
              <Text accessibilityRole="header" className="font-sora-semibold text-[22px] tracking-[-0.5px] text-primary">
                {title}
              </Text>
              {subtitle ? (
                <Text className="mt-1 font-madefor text-[13px]" style={{ color: muted }}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              className="h-10 w-10 items-center justify-center rounded-full bg-white active:opacity-70"
            >
              <Icon d={dashIcons.close} color={colors.primary} size={18} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function DashboardSheets({
  open,
  onChange,
  data,
}: {
  open: SheetKey | null;
  onChange: (sheet: SheetKey | null) => void;
  data: DashboardData;
}) {
  const close = () => onChange(null);

  return (
    <Sheet visible={open === 'team'} onClose={close} title="My Team" subtitle="The people looking after your project">
      <View className="rounded-[24px] border border-primary/10 bg-white px-[18px] py-1.5">
        {data.team.map((member, i) => (
          <TeamRow key={member.role} member={member} last={i === data.team.length - 1} />
        ))}
      </View>
      <Text className="mt-4 px-1 font-madefor text-[13px] leading-[19px]" style={{ color: body }}>
        Tap the phone icon to call. Chat with your team will be added here soon.
      </Text>
    </Sheet>
  );
}
