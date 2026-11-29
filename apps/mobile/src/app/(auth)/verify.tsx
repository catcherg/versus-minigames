import { useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
} from 'react-native';

import { authStyles as styles } from '@/auth/auth-styles';
import { isOtpCode, OTP_LENGTH } from '@/auth/email-otp';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

/** Matches the hosted project's limit of one email per user per 60 s. */
const RESEND_AFTER_S = 60;

export default function Verify() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(RESEND_AFTER_S);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1_000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function verify(token: string) {
    setChecking(true);
    setError(null);
    const result = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    if (result.error) {
      setChecking(false);
      setCode('');
      setError("That code didn't work. Check the latest email or resend.");
      // The field was disabled while checking, which drops focus: give it back for the retry.
      setTimeout(() => inputRef.current?.focus(), 0);
    }
    // On success the root layout's guard swaps this screen out: no navigation here.
  }

  function onChangeCode(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, OTP_LENGTH);
    setCode(digits);
    if (isOtpCode(digits) && !checking) void verify(digits);
  }

  async function resend() {
    setResendIn(RESEND_AFTER_S);
    setError(null);
    const result = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (result.error) setError(result.error.message);
  }

  const canResend = resendIn <= 0 && !checking;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.subtitle}>Enter the 6-digit code we sent to {email}.</Text>
      <TextInput
        ref={inputRef}
        style={[styles.input, styles.code]}
        value={code}
        onChangeText={onChangeCode}
        placeholder="000000"
        placeholderTextColor={colors.line}
        accessibilityLabel="6-digit code"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={OTP_LENGTH}
        autoFocus
        editable={!checking}
        testID="code-input"
      />
      {checking ? (
        <ActivityIndicator accessibilityLabel="Checking the code" color={colors.youText} />
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Pressable
        style={styles.linkButton}
        onPress={resend}
        disabled={!canResend}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canResend }}
        testID="resend-code"
      >
        <Text style={[styles.linkText, !canResend && styles.linkTextDisabled]}>
          {resendIn > 0 ? `Resend code in ${resendIn} s` : 'Resend code'}
        </Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}
