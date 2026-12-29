import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ChargesActionCard,
  cIcons,
  ClosedBanner,
  CompletionCard,
  ComplaintHero,
  FeedbackCard,
  FeedbackGiven,
  Field,
  InfoCard,
  InspectionCard,
  Journey,
  MediaStrip,
  MoreInfoCard,
  PaymentDueCard,
  PaymentsInfoCard,
  PaySheet,
  PrimaryButton,
  QuotationCard,
  ReviewCard,
  ScreenHeader,
  SecondaryButton,
  Sheet,
  useAction,
  VisitCard,
} from '@/components/complaints';
import { body, muted, SectionTitle } from '@/components/dashboard';
import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { formatDay } from '@/components/project-tracker';
import { BrandMark, Icon, icons } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import { payableNow, payeeOf, useComplaint, useComplaintActions } from '@/lib/complaints';
import { useTheme } from '@/providers/theme-provider';

// One complaint, from registration to closure. Action cards appear at the top
// when the client needs to do something; the rest is read-only.
export default function ComplaintScreen() {
  const { palette } = useTheme();
  const padding = useTabScreenPadding();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { complaint, loading, error, refresh } = useComplaint(Number(id));
  const actions = useComplaintActions();
  const [payFor, setPayFor] = useState<string | null>(null);
  const [visitPayPopup, setVisitPayPopup] = useState<{
    label: string;
    amount: number;
    repair: boolean;
  } | null>(null);
  const [donePopup, setDonePopup] = useState<{
    badge?: string;
    title: string;
    message: string;
    buttonLabel?: string;
  } | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawBusy, runWithdraw] = useAction();
  const [refreshing, setRefreshing] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home/complaints'));

  if (!complaint) {
    return (
      <View
        className="flex-1 px-5"
        style={{ paddingTop: insets.top + 14, backgroundColor: palette.background }}
      >
        <ScreenHeader title="Complaint" onBack={back} />
        {loading ? (
          <ActivityIndicator className="mt-10" color={colors.secondary} />
        ) : (
          <>
            <Text className="mt-10 text-center font-madefor text-[15px]" style={{ color: palette.textMuted }}>
              {error ?? 'We couldn’t find this complaint.'}
            </Text>
            {error ? (
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                className="mt-3 items-center py-2"
              >
                <Text className="font-madefor-semibold text-[14px] text-secondary">Try again</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    );
  }

  const c = complaint;
  const payee = payeeOf(c);
  const chargeToApprove =
    c.status === 'charges_approval' ? c.charges.find((x) => !x.approved) : undefined;
  const chargeToPay = payableNow(c);
  const payCharge = c.charges.find((x) => x.id === payFor) ?? null;
  // The client can withdraw until the complaint is approved.
  const canWithdraw =
    (c.status === 'under_review' || c.status === 'more_info') &&
    (!c.review || c.review.outcome === 'more_info');

  const done = (
    message: string,
    options?: { badge?: string; title?: string; buttonLabel?: string },
  ) =>
    setDonePopup({
      badge: options?.badge,
      title: options?.title ?? 'Done',
      message,
      buttonLabel: options?.buttonLabel ?? 'Got it',
    });

  return (
    <View className="flex-1" style={{ backgroundColor: palette.background }}>
      <KeyboardAwareScrollView
        {...tabScrollProps}
        bottomOffset={24}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...padding, paddingHorizontal: 20, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.secondary}
            colors={[colors.secondary]}
            progressBackgroundColor={palette.surface}
            onRefresh={() => {
              setRefreshing(true);
              refresh();
              setTimeout(() => setRefreshing(false), 800);
            }}
          />
        }
      >
        <View className="mx-auto w-full max-w-[520px] flex-1">
          <ScreenHeader
            title="Complaint"
            subtitle={`${c.code} · ${c.project_name}`}
            onBack={back}
          />

          <ComplaintHero complaint={c} />

          {/* What the client needs to do now */}
          <View className="mt-5 gap-4">
            {c.status === 'more_info' || c.info_requests.length ? (
              <MoreInfoCard
                complaint={c}
                onReply={async (text, media) => {
                  await actions.reply(c.id, text, media);
                  done('Thanks! Your reply has been sent to our team.');
                }}
              />
            ) : null}
            {chargeToApprove ? (
              <ChargesActionCard
                charge={chargeToApprove}
                onApprove={async (pref) => {
                  await actions.approveCharges(c.id, chargeToApprove.id, pref);
                  if (pref === 'pay_now') setPayFor(chargeToApprove.id);
                  else
                    setVisitPayPopup({
                      label: chargeToApprove.label,
                      amount: chargeToApprove.amount,
                      repair: chargeToApprove.kind === 'repair',
                    });
                }}
              />
            ) : null}
            {chargeToPay ? (
              <PaymentDueCard
                charge={chargeToPay}
                onPay={() => setPayFor(chargeToPay.id)}
                onSwitchToVisit={
                  chargeToPay.kind === 'visit'
                    ? async () => {
                        await actions.approveCharges(c.id, chargeToPay.id, 'pay_at_visit');
                        setVisitPayPopup({
                          label: chargeToPay.label,
                          amount: chargeToPay.amount,
                          repair: false,
                        });
                      }
                    : undefined
                }
              />
            ) : null}
            {c.status === 'quotation_shared' ? (
              <QuotationCard
                complaint={c}
                onAccept={async (payment) => {
                  await actions.acceptQuotation(c.id, payment);
                  done(
                    payment === 'pay_now'
                      ? 'Quotation accepted. Please complete the payment to get started.'
                      : 'Quotation accepted. We’ll schedule the work and keep you posted.',
                  );
                }}
                onReject={async (reason) => {
                  await actions.rejectQuotation(c.id, reason);
                  done('Quotation rejected. Our team will get back to you.');
                }}
              />
            ) : null}
            {(c.can_give_feedback || c.status === 'feedback_due') && !c.feedback && !c.detailed_feedback ? (
              <FeedbackCard
                complaint={c}
                onSubmit={async (payload) => {
                  await actions.giveFeedback(c.id, payload);
                  done('Your feedback has been submitted and helps us serve you better.', {
                    badge: 'Feedback submitted',
                    title: 'Thank you!',
                    buttonLabel: 'Done',
                  });
                }}
              />
            ) : null}
            <ClosedBanner complaint={c} />
          </View>

          {/* Updates */}
          <View className="mt-4 gap-4">
            <CompletionCard complaint={c} />
            <FeedbackGiven complaint={c} />
            {c.quotation && c.status !== 'quotation_shared' ? (
              <QuotationCard
                complaint={c}
                onAccept={() => Promise.resolve()}
                onReject={() => Promise.resolve()}
              />
            ) : null}
            <InspectionCard complaint={c} />
            <VisitCard complaint={c} />
            <PaymentsInfoCard charges={c.charges} />
            <ReviewCard complaint={c} />
          </View>

          <SectionTitle>Journey</SectionTitle>
          <Journey complaint={c} />

          <SectionTitle>Your complaint</SectionTitle>
          <InfoCard icon={cIcons.alert} title={c.category}>
            <Text style={{ color: palette.text }} className="mb-3 font-madefor text-[14px] leading-[21px]">
              {c.description}
            </Text>
            <Field label="Product" value={[c.product, c.component].filter(Boolean).join(' · ')} />
            <Field label="Preferred visit date" value={formatDay(c.preferred_visit_date)} />
            <Field label="Alternate mobile" value={c.alternate_mobile} />
            <Field label="Remarks" value={c.remarks} />
            <MediaStrip media={c.media} />
          </InfoCard>

          {/* Help */}
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/chat/[projectId]',
                params: { projectId: String(c.lead_id) },
              })
            }
            accessibilityRole="button"
            style={{
              backgroundColor: palette.surface,
              borderWidth: 1,
              borderColor: palette.border,
            }}
            className="mt-6 flex-row items-center gap-3 rounded-[20px] p-4 active:opacity-80"
          >
            <View className="h-10 w-10 items-center justify-center rounded-full bg-secondary/10">
              <Icon d={cIcons.user} color={colors.secondary} size={18} />
            </View>
            <View className="flex-1">
              <Text style={{ color: palette.text }} className="font-sora-semibold text-[14px]">Have a question?</Text>
              <Text className="mt-0.5 font-madefor text-[12px]" style={{ color: palette.textMuted }}>
                Message your project team in Chat
              </Text>
            </View>
            <Icon d={icons.chevronRight} color={palette.textMuted} size={18} />
          </Pressable>

          {canWithdraw ? (
            <Pressable
              onPress={() => setWithdrawing(true)}
              accessibilityRole="button"
              className="mt-4 items-center py-3"
            >
              <Text className="font-madefor-semibold text-[14px]" style={{ color: '#B91C1C' }}>
                Withdraw complaint
              </Text>
            </Pressable>
          ) : null}

          <BrandMark />
        </View>
      </KeyboardAwareScrollView>

      <PaySheet
        visible={!!payCharge}
        onClose={() => setPayFor(null)}
        charge={payCharge}
        code={c.code}
        payee={payee}
        onSubmitted={async (screenshot) => {
          if (!payCharge) return;
          await actions.submitPayment(c.id, payCharge.id, screenshot);
          setPayFor(null);
          done('Payment submitted. We’ll confirm it once our accounts team verifies it.');
        }}
      />

      <Sheet
        visible={withdrawing}
        onClose={() => setWithdrawing(false)}
        title="Withdraw complaint?"
        subtitle={c.code}
      >
        <Text className="mb-3 font-madefor text-[14px] leading-[21px]" style={{ color: palette.textMuted }}>
          Let us know why you’d like to withdraw it. You can always raise a new complaint later.
        </Text>
        <TextInput
          value={withdrawReason}
          onChangeText={setWithdrawReason}
          placeholder="Reason (required)"
          placeholderTextColor={palette.textMuted}
          multiline
          maxLength={500}
          className="min-h-[96px] rounded-[16px] px-4 py-3 font-madefor text-[15px]"
          style={{
            textAlignVertical: 'top',
            backgroundColor: palette.surfaceMuted,
            borderWidth: 1,
            borderColor: palette.border,
            color: palette.text,
          }}
          accessibilityLabel="Reason for withdrawing"
        />
        <View className="mt-4 flex-row gap-2.5">
          <SecondaryButton label="Keep it" onPress={() => setWithdrawing(false)} />
          <PrimaryButton
            label="Withdraw"
            danger
            flex
            busy={withdrawBusy}
            disabled={!withdrawReason.trim()}
            onPress={() =>
              void runWithdraw(() => actions.cancel(c.id, withdrawReason.trim())).then((ok) => {
                if (!ok) return;
                setWithdrawing(false);
                setWithdrawReason('');
              })
            }
          />
        </View>
      </Sheet>
      <Modal
        visible={visitPayPopup !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setVisitPayPopup(null)}
        statusBarTranslucent
      >
        <View className="flex-1 items-center justify-center bg-black/55 px-6">
          <View
            accessibilityViewIsModal
            style={{
              backgroundColor: palette.surface,
              borderWidth: 1,
              borderColor: palette.border,
            }}
            className="w-full max-w-[380px] items-center rounded-[28px] p-6"
          >
            <View
              className="h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: 'rgba(34,197,94,0.16)' }}
            >
              <Icon d={cIcons.check} color="#22C55E" size={26} />
            </View>

            <View className="mt-4 rounded-full bg-secondary/12 px-3 py-1">
              <Text className="font-madefor-semibold text-[11px] uppercase tracking-[0.8px] text-secondary">
                {visitPayPopup?.repair ? 'Pay at completion' : 'Pay during visit'}
              </Text>
            </View>

            <Text
              accessibilityRole="header"
              style={{ color: palette.text }}
              className="mt-3 text-center font-sora-semibold text-[21px] tracking-[-0.4px]"
            >
              Charges Approved
            </Text>

            <Text
              style={{ color: palette.textMuted }}
              className="mt-2 text-center font-madefor text-[14px] leading-[20px]"
            >
              {visitPayPopup?.repair
                ? 'Please pay the team directly once the repair work is completed.'
                : 'Please pay the team directly during the scheduled site visit.'}
            </Text>

            {visitPayPopup ? (
              <View
                style={{
                  backgroundColor: palette.surfaceMuted,
                  borderWidth: 1,
                  borderColor: palette.border,
                }}
                className="mt-4 w-full flex-row items-center justify-between rounded-[18px] px-4 py-3.5"
              >
                <Text style={{ color: palette.textMuted }} className="flex-1 font-madefor-medium text-[13px]">
                  {visitPayPopup.label}
                </Text>
                <Text style={{ color: palette.text }} className="font-sora-semibold text-[17px]">
                  ₹{visitPayPopup.amount.toLocaleString('en-IN')}
                </Text>
              </View>
            ) : null}

            <View className="mt-5 w-full flex-row">
              <PrimaryButton label="Got it" flex onPress={() => setVisitPayPopup(null)} />
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={donePopup !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDonePopup(null)}
        statusBarTranslucent
      >
        <View className="flex-1 items-center justify-center bg-black/55 px-6">
          <View
            accessibilityViewIsModal
            style={{
              backgroundColor: palette.surface,
              borderWidth: 1,
              borderColor: palette.border,
            }}
            className="w-full max-w-[360px] items-center rounded-[28px] p-6"
          >
            <View
              className="h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: 'rgba(34,197,94,0.16)' }}
            >
              <Icon d={cIcons.check} color="#22C55E" size={26} />
            </View>

            {donePopup?.badge ? (
              <View className="mt-4 rounded-full bg-secondary/12 px-3 py-1">
                <Text className="font-madefor-semibold text-[11px] uppercase tracking-[0.8px] text-secondary">
                  {donePopup.badge}
                </Text>
              </View>
            ) : null}

            <Text
              accessibilityRole="header"
              style={{ color: palette.text }}
              className="mt-3 text-center font-sora-semibold text-[21px] tracking-[-0.4px]"
            >
              {donePopup?.title}
            </Text>

            <Text
              style={{ color: palette.textMuted }}
              className="mt-2 text-center font-madefor text-[14px] leading-[20px]"
            >
              {donePopup?.message}
            </Text>

            <View className="mt-5 w-full flex-row">
              <PrimaryButton
                label={donePopup?.buttonLabel ?? 'Got it'}
                flex
                onPress={() => setDonePopup(null)}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
