import type { PropsWithChildren } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dashIcons, TeamRow } from '@/components/dashboard';
import { Icon } from '@/components/project-ui';
import type { DashboardData } from '@/lib/dashboard-api';
import { useTheme } from '@/providers/theme-provider';

// Bottom sheets opened from the Home dashboard.

export type SheetKey = 'team';

function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: PropsWithChildren<{ visible: boolean; onClose: () => void; title: string; subtitle?: string }>) {
  const { palette } = useTheme();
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
          style={{ backgroundColor: palette.background, paddingBottom: Math.max(insets.bottom, 16) + 8 }}
        >
          <View style={{ backgroundColor: palette.border }} className="mb-4 h-1.5 w-11 self-center rounded-full" />
          <View className="mb-2 flex-row items-start justify-between gap-3">
            <View className="flex-1">
              <Text accessibilityRole="header" style={{ color: palette.text }} className="font-sora-semibold text-[22px] tracking-[-0.5px]">
                {title}
              </Text>
              {subtitle ? (
                <Text className="mt-1 font-madefor text-[13px]" style={{ color: palette.textMuted }}>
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
              <Icon d={dashIcons.close} color={palette.primary} size={18} />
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
  const { palette } = useTheme();
  const close = () => onChange(null);

  return (
    <Sheet visible={open === 'team'} onClose={close} title="My Team" subtitle="The people looking after your project">
      <View
        style={{ backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}
        className="rounded-[24px] px-[18px] py-1.5"
      >
        {data.team.map((member, i) => (
          <TeamRow key={member.role} member={member} last={i === data.team.length - 1} />
        ))}
      </View>
      <Text className="mt-4 px-1 font-madefor text-[13px] leading-[19px]" style={{ color: palette.textMuted }}>
        Tap the phone icon to call. Chat with your team will be added here soon.
      </Text>
    </Sheet>
  );
}
