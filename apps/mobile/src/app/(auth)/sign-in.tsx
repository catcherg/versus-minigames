import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { authStyles as styles } from '@/auth/auth-styles';
import { isEmail, normalizeEmail } from '@/auth/email-otp';
import { supabase } from '@/lib/supabase';
import { colors, placeholderColor, space, text, type } from '@/theme';
import { Button } from '@/ui/button';

export default function SignIn() {
  const router = useRouter();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const email = normalizeEmail(input);
  const canSend = isEmail(email) && !sending;

  async function sendCode() {
    if (!canSend) return;
    setSending(true);
    setError(null);
    // New and returning users take the same path: the email carries a 6-digit code.
    const result = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    setSending(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    router.push({ pathname: '/verify', params: { email } });
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={local.mark} accessible={false}>
        <View style={[local.bar, local.barYou]} />
        <View style={[local.bar, local.barRival]} />
      </View>
      <Text style={type.hero} accessibilityRole="header">
        Versus
      </Text>
      <Text style={local.pitch}>Two-minute games against your friends. Winner takes the pot.</Text>
      <Text style={styles.subtitle}>
        Sign in with your email. We&apos;ll send you a 6-digit code.
      </Text>
      <TextInput
        style={styles.input}
        value={input}
        onChangeText={setInput}
        placeholder="you@example.com"
        placeholderTextColor={placeholderColor}
        accessibilityLabel="Email address"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={sendCode}
        editable={!sending}
        testID="email-input"
      />
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button
        label="Send code"
        onPress={() => void sendCode()}
        disabled={!isEmail(email)}
        busy={sending}
        testID="send-code"
      />
    </KeyboardAvoidingView>
  );
}

const local = StyleSheet.create({
  // The two corners as a mark: an ultramarine and a red bar, leaning the same way as the type.
  mark: { flexDirection: 'row', gap: 6, marginBottom: space.sm },
  bar: { width: 34, height: 12, borderRadius: 3, transform: [{ skewX: '-14deg' }] },
  barYou: { backgroundColor: colors.you },
  barRival: { backgroundColor: colors.rival },
  pitch: { ...text.body, fontSize: 19, lineHeight: 26, fontWeight: '600' },
});
