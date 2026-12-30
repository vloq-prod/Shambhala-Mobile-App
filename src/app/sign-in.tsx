import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { type ComponentRef, type ReactNode, type Ref, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  useWindowDimensions,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { z } from 'zod';

import { colors, fonts } from '@/constants/theme';
import {
  authErrorMessage,
  identifyAccount,
  loginSystemUser,
  resendCooldownFrom,
  sendArchitectOtp,
  sendClientOtp,
  verifyArchitectOtp,
  verifyClientOtp,
} from '@/lib/auth-api';
import { takeSignOutNotice } from '@/lib/apiClient';
import { useAppDispatch, useAppSelector } from '@/store';
import { IS_DEMO } from '@/lib/demo';
import { useTheme } from '@/providers/theme-provider';
import {
  type AccountType,
  setArchitectCredentials,
  setClientCredentials,
  setCredentials,
} from '@/store/auth-slice';
import { setCustomPrivileges } from '@/store/custom-privileges-slice';

type TextInputHandle = ComponentRef<typeof TextInput>;

const emailSchema = z.email('Enter a valid email address.');

// Fixed minimum so the card keeps its height on every step;
// content sits at the top and "Need help?" stays pinned to the bottom.
const CARD_MIN_HEIGHT = 340;
const CARD_MIN_HEIGHT_COMPACT = 326;

type Step = 'email' | 'choose' | 'password' | 'otp';

const headings: Record<Step, ReactNode> = {
  email: (
    <>
      Let’s get <Text className="text-secondary">started.</Text>
    </>
  ),
  choose: 'How are you signing in?',
  password: (
    <>
      Welcome <Text className="text-secondary">back.</Text>
    </>
  ),
  otp: (
    <>
      Check your <Text className="text-secondary">email.</Text>
    </>
  ),
};

// A plain JS function so the gesture worklet can schedule it; `Keyboard` itself
// isn't available on the UI thread.
function dismissKeyboard() {
  Keyboard.dismiss();
}

function formatSeconds(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function SignInScreen() {
  const { palette, isDark } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = height < 740;
  const dispatch = useAppDispatch();
  const signedIn = useAppSelector((state) => Boolean(state.auth.token));
  const [help, setHelp] = useState<'password' | 'support' | null>(null);
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  // A forced sign-out (e.g. the store lost app access) explains itself here.
  const [error, setError] = useState<string | null>(() => takeSignOutNotice());
  const [availableAccountTypes, setAvailableAccountTypes] = useState<AccountType[]>([]);
  const [otpAccountType, setOtpAccountType] = useState<'client' | 'architect'>('client');
  const [choosingType, setChoosingType] = useState<AccountType | null>(null);
  const multipleAccountTypes = availableAccountTypes.length > 1;
  const [now, setNow] = useState(() => Date.now());
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const passwordRef = useRef<TextInputHandle>(null);
  const otpRef = useRef<TextInputHandle>(null);

  // Steps change inside a pending request, so focus once it settles rather than on mount.
  useEffect(() => {
    if (busy) return;
    if (step === 'password') passwordRef.current?.focus();
    if (step === 'otp') otpRef.current?.focus();
  }, [step, busy]);

  useEffect(() => {
    if (step !== 'otp') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  const secondsUntil = (deadline: number | null) =>
    deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
  const otpExpiresIn = secondsUntil(otpExpiresAt);
  const resendIn = secondsUntil(resendAt);
  const otpExpired = otpExpiresAt !== null && otpExpiresIn === 0;

  function resetMessages() {
    setFieldError(null);
    setError(null);
  }

  function goTo(next: Step) {
    resetMessages();
    setStep(next);
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    resetMessages();
    setBusy(true);
    try {
      await task();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function continueWithEmail() {
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0].message);
      return;
    }
    void run(async () => {
      const { email: normalized, account_types } = await identifyAccount(parsed.data);
      setEmail(normalized);
      setAvailableAccountTypes(account_types);
      if (account_types.length > 1) goTo('choose');
      else await chooseAccount(account_types[0], normalized);
    });
  }

  async function chooseAccount(type: AccountType, forEmail = email) {
    setChoosingType(type);
    try {
      if (type === 'system_user') {
        setPassword('');
        goTo('password');
      } else {
        setOtpAccountType(type);
        await requestOtp(forEmail, type);
      }
    } finally {
      setChoosingType(null);
    }
  }

  async function requestOtp(forEmail = email, type: 'client' | 'architect' = otpAccountType) {
    try {
      const data =
        type === 'architect' ? await sendArchitectOtp(forEmail) : await sendClientOtp(forEmail);
      const sentAt = Date.now();
      setNow(sentAt);
      setOtpExpiresAt(sentAt + data.expires_in_seconds * 1000);
      setResendAt(sentAt + data.resend_after_seconds * 1000);
      setOtp('');
      goTo('otp');
    } catch (err) {
      const retryAfter = resendCooldownFrom(err);
      if (retryAfter === null) throw err;
      // A code was sent less than a minute ago and is still valid.
      const current = Date.now();
      setNow(current);
      setResendAt(current + retryAfter * 1000);
      goTo('otp');
      setError(authErrorMessage(err));
    }
  }

  function signInWithPassword() {
    if (!password) {
      setFieldError('Enter your password.');
      return;
    }
    void run(async () => {
      const data = await loginSystemUser(email, password);
      dispatch(setCredentials({ user: data.user, token: data.token }));
      dispatch(setCustomPrivileges(data.customPrivileges ?? []));
    });
  }

  function verifyOtp(code = otp) {
    if (!/^\d{6}$/.test(code)) {
      setFieldError('Enter the 6-digit code.');
      return;
    }
    void run(async () => {
      if (otpAccountType === 'architect') {
        const data = await verifyArchitectOtp(email, code);
        dispatch(setArchitectCredentials(data));
      } else {
        const data = await verifyClientOtp(email, code);
        dispatch(setClientCredentials(data));
      }
    });
  }

  function changeEmail() {
    setPassword('');
    setOtp('');
    setOtpExpiresAt(null);
    setResendAt(null);
    goTo('email');
  }

  const emailSummary = (
    <View
      style={{
        backgroundColor: palette.surfaceMuted,
        borderWidth: 1,
        borderColor: palette.border,
      }}
      className="flex-row items-center justify-between rounded-xl py-1 pl-4 pr-1"
    >
      <View className="flex-1 flex-row items-center gap-3">
        <SignInIcon name="mail" color={palette.primary} />
        <Text
          numberOfLines={1}
          style={{ color: palette.text }}
          className="flex-1 font-madefor-medium text-[14px]"
        >
          {email}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Use a different email"
        disabled={busy}
        onPress={changeEmail}
        className="min-h-11 justify-center px-3 active:opacity-70"
      >
        <Text className="font-madefor-medium text-[13px] text-secondary">Change</Text>
      </Pressable>
    </View>
  );

  // Swiping down anywhere on the screen closes the keyboard. Taps are unaffected because
  // the pan only activates after a 20pt downward drag.
  const swipeDownToDismiss = usePanGesture({
    activeOffsetY: 20,
    failOffsetX: [-20, 20],
    onActivate: () => {
      'worklet';
      scheduleOnRN(dismissKeyboard);
    },
  });

  // Signing in (or a restored session) sets the token, which opens the main page.
  if (signedIn || IS_DEMO) return <Redirect href="/home" />;

  return (
    <GestureDetector gesture={swipeDownToDismiss}>
      <View style={{ backgroundColor: palette.background }} className="flex-1 overflow-hidden">
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height: height * 0.64 }]}>
          <Image
            source={require('@/assets/background-imgs/aranprime-KbytCpI1i5I-unsplash.jpg')}
            contentFit="cover"
            contentPosition={{ top: '100%', left: '50%' }}
            style={{
              position: 'absolute',
              top: -height * 0.1,
              left: 0,
              width: '100%',
              height: height * 0.64,
            }}
            accessible={false}
          />
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="sign-in-photo-shade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000000" stopOpacity="0.2" />
                <Stop offset="0.45" stopColor="#000000" stopOpacity="0.08" />
                <Stop
                  offset="0.78"
                  stopColor={isDark ? palette.background : colors.canvas}
                  stopOpacity="0.72"
                />
                <Stop
                  offset="1"
                  stopColor={isDark ? palette.background : colors.canvas}
                  stopOpacity="1"
                />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#sign-in-photo-shade)" />
          </Svg>
        </View>
        <View pointerEvents="none" className="absolute left-7" style={{ top: insets.top + 14 }}>
          <Image
            source={require('@/assets/expo.icon/Shambhala-Logo.avif')}
            accessibilityLabel="Shambhala"
            contentFit="contain"
            contentPosition="left"
            style={{ width: compact ? 174 : 190, height: compact ? 49 : 54 }}
          />
        </View>

        <View
          pointerEvents="none"
          className="flex-1 justify-end px-7"
          style={{ paddingTop: insets.top + 78, paddingBottom: compact ? 16 : 22 }}
        >
          <Text
            className={`font-sora-semibold tracking-[-0.8px] text-foreground ${compact ? 'text-[23px] leading-[29px]' : 'text-[27px] leading-[34px]'}`}
          >
            Your team,{'\n'}your projects.
          </Text>
          <Text className="mt-2 font-madefor text-[15px] leading-[22px] text-white/80">
            All in one place.
          </Text>
        </View>

        {/* Only the card rises with the keyboard; the hero copy stays put underneath it. */}
        <KeyboardAvoidingView behavior="position" automaticOffset>
          <View
            className="w-full rounded-t-[30px]"
            style={{
              backgroundColor: palette.surface,
              paddingTop: compact ? 24 : 30,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              paddingHorizontal: 28,
            }}
          >
            <View
              className="mx-auto w-full max-w-[460px]"
              style={{ minHeight: compact ? CARD_MIN_HEIGHT_COMPACT : CARD_MIN_HEIGHT }}
            >
              {(step === 'password' || step === 'otp') && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  disabled={busy}
                  onPress={() => (multipleAccountTypes ? goTo('choose') : changeEmail())}
                  className="-ml-2 mb-1 h-10 w-10 items-center justify-center active:opacity-70"
                >
                  <SignInIcon name="back" color={palette.primary} />
                </Pressable>
              )}
              <Text
                accessibilityRole="header"
                style={{ color: palette.text }}
                className={`font-sora-semibold tracking-[-1px] ${compact ? 'text-[28px] leading-[36px]' : 'text-[32px] leading-[40px]'}`}
              >
                {headings[step]}
              </Text>

              {step === 'email' && (
                <View style={{ marginTop: compact ? 22 : 28 }}>
                  <Field
                    label="Email"
                    error={fieldError}
                    labelIcon="mail"
                    hint="Please enter your email ID."
                    value={email}
                    onChangeText={(value) => {
                      setEmail(value);
                      setFieldError(null);
                    }}
                    editable={!busy}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="go"
                    onSubmitEditing={continueWithEmail}
                    placeholder="you@example.com"
                  />
                  <ErrorBanner message={error} />
                  <PrimaryButton
                    label="Continue"
                    busyLabel="Checking…"
                    busy={busy}
                    onPress={continueWithEmail}
                  />
                </View>
              )}

              {step === 'choose' && (
                <View className="gap-3" style={{ marginTop: compact ? 16 : 20 }}>
                  {emailSummary}
                  <Text
                    style={{ color: palette.textMuted }}
                    className="font-madefor text-[14px] leading-5"
                  >
                    This email is linked to multiple accounts. Choose how you’d like to sign in.
                  </Text>
                  {availableAccountTypes.includes('system_user') && (
                    <AccountOption
                      icon="briefcase"
                      title="I’m a team member"
                      description="Sign in with your password"
                      disabled={busy}
                      onPress={() => void run(() => chooseAccount('system_user'))}
                    />
                  )}
                  {availableAccountTypes.includes('client') && (
                    <AccountOption
                      icon="user"
                      title="I’m a client"
                      description="Get a one-time code by email"
                      disabled={busy}
                      busy={busy && choosingType === 'client'}
                      onPress={() => void run(() => chooseAccount('client'))}
                    />
                  )}
                  {availableAccountTypes.includes('architect') && (
                    <AccountOption
                      icon="compass"
                      title="I’m an architect"
                      description="Get a one-time code by email"
                      disabled={busy}
                      busy={busy && choosingType === 'architect'}
                      onPress={() => void run(() => chooseAccount('architect'))}
                    />
                  )}
                  <ErrorBanner message={error} />
                </View>
              )}

              {step === 'password' && (
                <View className="gap-[18px]" style={{ marginTop: compact ? 16 : 20 }}>
                  {emailSummary}
                  <View>
                    <Field
                      ref={passwordRef}
                      label="Password"
                      icon="lock"
                      error={fieldError}
                      value={password}
                      onChangeText={(value) => {
                        setPassword(value);
                        setFieldError(null);
                      }}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="current-password"
                      textContentType="password"
                      returnKeyType="go"
                      onSubmitEditing={signInWithPassword}
                      placeholder="Enter your password"
                      accessory={
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                          accessibilityState={{ selected: showPassword }}
                          onPress={() => setShowPassword(!showPassword)}
                          className="h-12 w-12 items-center justify-center"
                        >
                          <SignInIcon
                            name={showPassword ? 'eye-off' : 'eye'}
                            color={palette.primary}
                          />
                        </Pressable>
                      }
                    />
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setHelp('password')}
                      className="min-h-11 self-end justify-center py-2 active:opacity-70"
                    >
                      <Text className="font-madefor-medium text-[13px] text-secondary">
                        Forgot password?
                      </Text>
                    </Pressable>
                    <ErrorBanner message={error} />
                    <PrimaryButton
                      label="Sign in"
                      busyLabel="Signing in…"
                      busy={busy}
                      onPress={signInWithPassword}
                    />
                  </View>
                </View>
              )}

              {step === 'otp' && (
                <View className="gap-[18px]" style={{ marginTop: compact ? 16 : 20 }}>
                  <Text
                    style={{ color: palette.textMuted }}
                    className="font-madefor text-[14px] leading-5"
                  >
                    We sent a 6-digit code to{' '}
                    <Text style={{ color: palette.text }} className="font-madefor-semibold">
                      {email}
                    </Text>
                    .
                  </Text>
                  <View>
                    <Field
                      label="Sign-in code"
                      icon="lock"
                      error={fieldError}
                      value={otp}
                      onChangeText={(value) => {
                        const digits = value.replace(/\D/g, '').slice(0, 6);
                        setOtp(digits);
                        setFieldError(null);
                        if (digits.length === 6) verifyOtp(digits);
                      }}
                      ref={otpRef}
                      keyboardType="number-pad"
                      maxLength={6}
                      autoComplete="one-time-code"
                      textContentType="oneTimeCode"
                      returnKeyType="go"
                      onSubmitEditing={() => verifyOtp()}
                      placeholder="000000"
                      inputStyle={{
                        fontFamily: fonts.sora.semibold,
                        letterSpacing: 6,
                        fontSize: 18,
                      }}
                    />
                    <View className="mt-2 flex-row items-center justify-end">
                      {resendIn > 0 ? (
                        <Text
                          style={{ color: palette.textMuted }}
                          className="min-h-11 py-3 font-madefor-medium text-[13px]"
                        >
                          Resend code in {formatSeconds(resendIn)}
                        </Text>
                      ) : (
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() => void run(() => requestOtp())}
                          className="min-h-11 justify-center py-2 active:opacity-70"
                        >
                          <Text className="font-madefor-medium text-[13px] text-secondary">
                            Resend code
                          </Text>
                        </Pressable>
                      )}
                    </View>
                    <ErrorBanner message={error} />
                    <PrimaryButton
                      label="Verify and sign in"
                      busyLabel="Verifying…"
                      busy={busy}
                      disabled={otpExpired}
                      onPress={() => verifyOtp()}
                    />
                  </View>
                </View>
              )}

              <View className="mt-auto flex-row items-center justify-center pt-3">
                <Text style={{ color: palette.text }} className="font-madefor-medium text-[13px]">
                  Need help?{' '}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setHelp('support')}
                  className="min-h-11 justify-center active:opacity-70"
                >
                  <Text className="font-madefor-medium text-[13px] text-secondary">
                    Contact support
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>

        <Modal
          visible={help !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setHelp(null)}
        >
          <View className="flex-1 justify-center bg-black/65 px-7">
            <View
              accessibilityViewIsModal
              className="mx-auto w-full max-w-[400px] rounded-[24px] border border-white/15 bg-primary p-6"
            >
              <Text
                accessibilityRole="header"
                className="font-sora-semibold text-[21px] leading-7 text-foreground"
              >
                {help === 'password' ? 'Password assistance' : 'Contact support'}
              </Text>
              <Text className="mt-3 font-madefor text-[15px] leading-6 text-white/80">
                {help === 'password'
                  ? 'Please contact your workspace administrator to reset your password.'
                  : 'Your workspace administrator can help with account access and sign-in issues.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setHelp(null)}
                className="mt-6 min-h-12 items-center justify-center rounded-xl bg-secondary"
              >
                <Text className="font-sora-semibold text-[14px] text-foreground">Got it</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    </GestureDetector>
  );
}

function Field({
  ref,
  label,
  labelIcon,
  icon,
  error,
  hint,
  accessory,
  inputStyle,
  onFocus,
  onBlur,
  ...inputProps
}: TextInputProps & {
  ref?: Ref<TextInputHandle>;
  label: string;
  labelIcon?: keyof typeof iconPaths;
  icon?: keyof typeof iconPaths;
  error: string | null;
  hint?: string;
  accessory?: ReactNode;
  inputStyle?: TextInputProps['style'];
}) {
  const { palette } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-1.5">
        {labelIcon && <SignInIcon name={labelIcon} color={palette.primary} size={15} />}
        <Text
          style={{ color: palette.text }}
          className="font-madefor-semibold text-[13px] leading-[18px]"
        >
          {label}
        </Text>
      </View>
      <View
        // Keep `style` present and only vary opacity: toggling it on/off makes NativeWind
        // remount the subtree, which blurs the input and closes the keyboard.
        style={[
          styles.fieldFocus,
          {
            shadowOpacity: focused ? 0.14 : 0,
            backgroundColor: palette.surfaceMuted,
            borderColor: error || focused ? colors.secondary : palette.border,
          },
        ]}
        className="flex-row items-center rounded-xl border"
      >
        {icon ? (
          <View className="pl-4">
            <SignInIcon name={icon} color={focused ? colors.secondary : palette.primary} />
          </View>
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          placeholderTextColor={palette.textMuted}
          selectionColor={colors.secondary}
          className={`min-h-[48px] flex-1 ${icon ? 'px-3' : 'px-4'} py-3 text-[14px]`}
          style={[{ fontFamily: fonts.madefor.regular, color: palette.text }, inputStyle]}
          {...inputProps}
        />
        {accessory}
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          style={{ color: palette.text }}
          className="font-madefor text-xs leading-4"
        >
          {error}
        </Text>
      ) : (
        hint && (
          <Text style={{ color: palette.textMuted }} className="font-madefor text-xs leading-4">
            {hint}
          </Text>
        )
      )}
    </View>
  );
}

function ErrorBanner({ message }: { message: string | null }) {
  const { palette } = useTheme();
  if (!message) return null;
  return (
    <View className="mt-3 flex-row gap-2 rounded-xl border border-secondary/40 bg-secondary/5 p-3">
      <SignInIcon name="info" color={colors.secondary} />
      <Text
        accessibilityRole="alert"
        style={{ color: palette.text }}
        className="flex-1 font-madefor text-[13px] leading-[18px]"
      >
        {message}
      </Text>
    </View>
  );
}

function PrimaryButton({
  label,
  busyLabel,
  busy,
  disabled = false,
  onPress,
}: {
  label: string;
  busyLabel: string;
  busy: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy || disabled, busy }}
      onPress={onPress}
      style={styles.signInButton}
      className="mt-5 min-h-[52px] flex-row items-center justify-center gap-3 rounded-xl bg-secondary px-5 active:opacity-80 disabled:opacity-60"
    >
      {busy ? (
        <>
          <ActivityIndicator color={colors.foreground} />
          <Text className="font-sora-semibold text-[15px] text-foreground">{busyLabel}</Text>
        </>
      ) : (
        <>
          <Text className="font-sora-semibold text-[15px] text-foreground">{label}</Text>
          <SignInIcon name="arrow" />
        </>
      )}
    </Pressable>
  );
}

function AccountOption({
  icon,
  title,
  description,
  disabled,
  busy = false,
  onPress,
}: {
  icon: keyof typeof iconPaths;
  title: string;
  description: string;
  disabled: boolean;
  busy?: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={description}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: palette.surfaceMuted,
        borderColor: palette.border,
      }}
      className="min-h-[64px] flex-row items-center gap-4 rounded-xl border px-4 py-3 active:border-secondary disabled:opacity-60"
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-secondary/15">
        <SignInIcon name={icon} color={colors.secondary} />
      </View>
      <View className="flex-1">
        <Text style={{ color: palette.text }} className="font-sora-semibold text-[15px]">
          {title}
        </Text>
        <Text style={{ color: palette.textMuted }} className="mt-0.5 font-madefor text-[13px]">
          {description}
        </Text>
      </View>
      {busy ? (
        <ActivityIndicator color={colors.secondary} />
      ) : (
        <SignInIcon name="arrow" color={palette.primary} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fieldFocus: {
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
  },
  signInButton: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 3,
  },
});

const iconPaths = {
  arrow: 'M4 12h15m-5-5 5 5-5 5',
  back: 'M20 12H5m5-5-5 5 5 5',
  mail: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 2 9 6 9-6',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm6 4v3',
  eye: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  'eye-off':
    'm3 3 18 18M10.6 5.1A12 12 0 0 1 12 5c7 0 10 7 10 7a18 18 0 0 1-3 4M6 6.5A18 18 0 0 0 2 12s3 7 10 7a12 12 0 0 0 5-1M10 10a3 3 0 0 0 4 4',
  info: 'M12 8h.01M12 11v5M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  briefcase:
    'M4 8h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Zm5 0V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
  compass:
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm4.24-14.24-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12Z',
} as const;

function SignInIcon({
  name,
  color = '#FFFFFF',
  size = 20,
}: {
  name: keyof typeof iconPaths;
  color?: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d={iconPaths[name]}
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
