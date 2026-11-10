import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
} from 'react-native';

import { authStyles as styles } from '@/auth/auth-styles';
import { isEmail, normalizeEmail } from '@/auth/email-otp';
import { supabase } from '@/lib/supabase';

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
      <Text style={styles.title} accessibilityRole="header">
        Versus Minigames
      </Text>
      <Text style={styles.subtitle}>
        Sign in with your email. We&apos;ll send you a 6-digit code.
      </Text>
      <TextInput
        style={styles.input}
        value={input}
        onChangeText={setInput}
        placeholder="you@example.com"
        placeholderTextColor="#8E8E93"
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
      <Pressable
        style={({ pressed }) => [
          styles.button,
          !canSend && styles.buttonDisabled,
          pressed && styles.buttonPressed,
        ]}
        onPress={sendCode}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSend, busy: sending }}
        testID="send-code"
      >
        {sending ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.buttonText}>Send code</Text>
        )}
      </Pressable>
    </KeyboardAvoidingView>
  );
}
