import { Linking, Pressable, Text, View } from 'react-native';

import {
  body,
  Card,
  dashIcons,
  muted,
  PaidBar,
  PhotoBackdrop,
  ProgressRing,
} from '@/components/dashboard';
import { formatDay } from '@/components/project-tracker';
import { Icon } from '@/components/project-ui';
import { dashboardImages } from '@/constants/dashboard-images';
import { colors } from '@/constants/theme';
import {
  computeMilestonePayments,
  type DashboardPayments,
  type PaymentReceipt,
  type TeamMember,
} from '@/lib/dashboard-api';
import type { TrackerStage } from '@/lib/projects-api';
import { useTheme } from '@/providers/theme-provider';

// Building blocks of the My Payments screen. Read-only for the client. The
// CRM records payments as they are received, so this shows what's paid.

export const payIcons = {
  receipt: 'M4 2v20l3-2 3 2 3-2 3 2 3-2V2l-3 2-3-2-3 2-3-2-3 2zM8 8h8M8 12h8M8 16h5',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
} as const;

/* -------------------------------- Summary -------------------------------- */

export function PaymentsSummary({
  payments,
  stages,
}: {
  payments: DashboardPayments;
  stages?: TrackerStage[];
}) {
  const hasBookingPayment = Boolean(
    payments.booking_approved || payments.paid > 0 || payments.receipts.length > 0,
  );
  const milestone = computeMilestonePayments(stages, undefined, hasBookingPayment);
  const hasValue = milestone !== null || payments.booking_value > 0;
  const pct = milestone
    ? milestone.paidPct
    : payments.booking_value > 0
      ? Math.min(100, Math.round((payments.paid / payments.booking_value) * 100))
      : 0;
  const remainingPct = milestone ? milestone.remainingPct : hasValue ? Math.max(0, 100 - pct) : 0;
  const count = milestone ? milestone.receipts.length : payments.receipts.length;

  return (
    <View className="overflow-hidden rounded-[28px] bg-primary px-5 pb-5 pt-[22px]">
      <PhotoBackdrop source={dashboardImages.bedroom} />

      <View className="flex-row items-center gap-4">
        <View className="flex-1">
          <Text className="font-madefor text-[12px] uppercase tracking-[1px] text-white/70">
            Total paid
          </Text>
          <Text className="mt-1 font-sora-semibold text-[30px] leading-[36px] tracking-[-0.5px] text-white">
            {hasValue ? `${pct}%` : '—'}
          </Text>
          {hasValue ? (
            <Text className="mt-1 font-madefor text-[13px] text-white/70">
              of total payment
            </Text>
          ) : null}
        </View>
        {hasValue ? (
          <ProgressRing percent={pct} size={92} stroke={8} color="#4ADE80">
            <Text
              className="font-sora-semibold text-[20px] text-white"
              accessibilityLabel={`${pct} percent paid`}
            >
              {`${pct}%`}
            </Text>
            <Text className="font-madefor text-[10px] text-white/60">paid</Text>
          </ProgressRing>
        ) : null}
      </View>

      {hasValue ? (
        <View className="mt-5">
          <PaidBar paid={pct} total={100} dark />
        </View>
      ) : null}

      <View className="mt-4 flex-row border-t border-white/15 pt-4">
        {hasValue ? (
          <Stat
            label="Remaining"
            value={remainingPct === 0 ? 'Fully paid' : `${remainingPct}%`}
          />
        ) : null}
        <Stat label="Payments" value={`${count} paid`} />
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1">
      <Text className="font-madefor text-[12px] text-white/60">{label}</Text>
      <Text className="mt-0.5 font-sora-semibold text-[16px] text-white">{value}</Text>
    </View>
  );
}

/* -------------------------------- History -------------------------------- */

function ReceiptRow({
  label,
  date,
  pct,
  last,
}: {
  label: string;
  date: string | null;
  pct: number | null;
  last: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View
      className="flex-row items-center gap-3 py-3.5"
      style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: palette.border }}
    >
      <View
        className="h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: '#DCFCE7' }}
      >
        <Icon d={dashIcons.check} color="#15803D" size={18} />
      </View>
      <View className="flex-1">
        <Text className="font-sora-semibold text-[14px]" style={{ color: palette.text }}>
          {label}
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
          {date ? `Paid ${formatDay(date)}` : 'Paid'}
        </Text>
      </View>
      {pct !== null ? (
        <Text className="font-sora-semibold text-[15px]" style={{ color: '#15803D' }}>
          {`+${pct}%`}
        </Text>
      ) : null}
    </View>
  );
}

export function PaymentHistory({
  receipts,
  bookingValue = 0,
  stages,
  bookingApproved = false,
}: {
  receipts: PaymentReceipt[];
  bookingValue?: number;
  stages?: TrackerStage[];
  bookingApproved?: boolean;
}) {
  const { palette } = useTheme();
  const hasBookingPayment = Boolean(bookingApproved || receipts.length > 0);
  const milestone = computeMilestonePayments(stages, undefined, hasBookingPayment);
  const items = milestone
    ? milestone.receipts.map((m) => ({
        key: m.id,
        label: m.label,
        date: m.date,
        pct: m.percent,
      }))
    : receipts.map((r) => ({
        key: String(r.id),
        label: r.label,
        date: r.date,
        pct: bookingValue > 0 ? Math.round((r.amount / bookingValue) * 100) : null,
      }));

  if (!items.length) {
    return (
      <Card className="items-center p-6">
        <Icon d={payIcons.receipt} color={palette.textMuted} size={26} />
        <Text className="mt-2 text-center font-madefor text-[13px]" style={{ color: palette.textMuted }}>
          Payments you make will appear here.
        </Text>
      </Card>
    );
  }
  return (
    <Card className="px-[18px] py-1">
      {items.map((item, i) => (
        <ReceiptRow
          key={item.key}
          label={item.label}
          date={item.date}
          pct={item.pct}
          last={i === items.length - 1}
        />
      ))}
    </Card>
  );
}

/* ---------------------------------- Help --------------------------------- */

export function PaymentHelpCard({ contact }: { contact: TeamMember | undefined }) {
  const { palette } = useTheme();
  return (
    <View
      className="flex-row items-center gap-3.5 rounded-[24px] border p-4"
      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
    >
      <View
        className="h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: palette.surfaceMuted }}
      >
        <Icon d={payIcons.info} color={palette.primary} size={20} />
      </View>
      <View className="flex-1">
        <Text className="font-sora-semibold text-[14px]" style={{ color: palette.text }}>
          Questions about a payment?
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px] leading-[17px]" style={{ color: palette.textMuted }}>
          {contact
            ? `Talk to ${contact.name}, your ${contact.role.toLowerCase()}.`
            : 'Talk to your project team.'}
        </Text>
      </View>
      {contact?.phone ? (
        <Pressable
          onPress={() => Linking.openURL(`tel:${contact.phone}`).catch(() => undefined)}
          accessibilityRole="button"
          accessibilityLabel={`Call ${contact.name}`}
          hitSlop={8}
          className="h-11 flex-row items-center gap-1.5 rounded-full px-4 active:opacity-80"
          style={{ backgroundColor: colors.primary }}
        >
          <Icon d={dashIcons.phone} color="#FFFFFF" size={15} />
          <Text className="font-sora-medium text-[13px] text-white">Call</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
