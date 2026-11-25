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
import type { DashboardPayments, PaymentReceipt, TeamMember } from '@/lib/dashboard-api';
import { formatINR } from '@/lib/projects-api';

// Building blocks of the My Payments screen. Read-only for the client. The
// CRM records payments as they are received, so this shows what's paid.

export const payIcons = {
  receipt: 'M4 2v20l3-2 3 2 3-2 3 2 3-2V2l-3 2-3-2-3 2-3-2-3 2zM8 8h8M8 12h8M8 16h5',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
} as const;

/* -------------------------------- Summary -------------------------------- */

export function PaymentsSummary({ payments }: { payments: DashboardPayments }) {
  const hasValue = payments.booking_value > 0;
  const pct = hasValue
    ? Math.min(100, Math.round((payments.paid / payments.booking_value) * 100))
    : 0;
  const count = payments.receipts.length;

  return (
    <View className="overflow-hidden rounded-[28px] bg-primary px-5 pb-5 pt-[22px]">
      <PhotoBackdrop source={dashboardImages.bedroom} />

      <View className="flex-row items-center gap-4">
        <View className="flex-1">
          <Text className="font-madefor text-[12px] uppercase tracking-[1px] text-white/70">
            Total paid
          </Text>
          <Text className="mt-1 font-sora-semibold text-[30px] leading-[36px] tracking-[-0.5px] text-white">
            {formatINR(payments.paid)}
          </Text>
          {hasValue ? (
            <Text className="mt-1 font-madefor text-[13px] text-white/70">
              {`of ${formatINR(payments.booking_value)} booking value`}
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
          <PaidBar paid={payments.paid} total={payments.booking_value} dark />
        </View>
      ) : null}

      <View className="mt-4 flex-row border-t border-white/15 pt-4">
        {hasValue ? (
          <Stat
            label="Remaining"
            value={payments.remaining === 0 ? 'Fully paid' : formatINR(payments.remaining)}
          />
        ) : null}
        <Stat label="Payments" value={`${count} received`} />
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

function ReceiptRow({ receipt, last }: { receipt: PaymentReceipt; last: boolean }) {
  return (
    <View
      className={`flex-row items-center gap-3 py-3.5 ${last ? '' : 'border-b border-primary/10'}`}
    >
      <View
        className="h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: '#DCFCE7' }}
      >
        <Icon d={dashIcons.check} color="#15803D" size={18} />
      </View>
      <View className="flex-1">
        <Text className="font-sora-semibold text-[14px] text-primary">{receipt.label}</Text>
        <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: muted }}>
          {`Received ${formatDay(receipt.date)}`}
        </Text>
      </View>
      <Text className="font-sora-semibold text-[15px]" style={{ color: '#15803D' }}>
        {`+${formatINR(receipt.amount)}`}
      </Text>
    </View>
  );
}

export function PaymentHistory({ receipts }: { receipts: PaymentReceipt[] }) {
  if (!receipts.length) {
    return (
      <Card className="items-center p-6">
        <Icon d={payIcons.receipt} color={muted} size={26} />
        <Text className="mt-2 text-center font-madefor text-[13px]" style={{ color: body }}>
          Payments you make will appear here.
        </Text>
      </Card>
    );
  }
  return (
    <Card className="px-[18px] py-1">
      {receipts.map((r, i) => (
        <ReceiptRow key={r.id} receipt={r} last={i === receipts.length - 1} />
      ))}
    </Card>
  );
}

/* ---------------------------------- Help --------------------------------- */

export function PaymentHelpCard({ contact }: { contact: TeamMember | undefined }) {
  return (
    <View className="flex-row items-center gap-3.5 rounded-[24px] border border-primary/10 bg-primary/[0.04] p-4">
      <View className="h-11 w-11 items-center justify-center rounded-full bg-white">
        <Icon d={payIcons.info} color={colors.primary} size={20} />
      </View>
      <View className="flex-1">
        <Text className="font-sora-semibold text-[14px] text-primary">
          Questions about a payment?
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px] leading-[17px]" style={{ color: body }}>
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
