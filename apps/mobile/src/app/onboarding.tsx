import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { RULES_VERSION } from '@versus/game-core';

import { ApiError } from '@/api/api-error';
import { claimProfile, isUsernameTaken } from '@/api/profile';
import { authStyles as form } from '@/auth/auth-styles';
import { RulesSummary } from '@/components/rules-summary';
import { MY_PROFILE_KEY } from '@/hooks/use-my-profile';
import { signOut } from '@/lib/sign-out';
import { colors, placeholderColor, radius, space, text } from '@/theme';
import { Button } from '@/ui/button';
import { Card } from '@/ui/card';
import {
  DISPLAY_NAME_MAX_LENGTH,
  isValidDisplayName,
  isValidUsername,
  normalizeDisplayName,
  normalizeUsername,
  USERNAME_MAX_LENGTH,
} from '@/lib/username';

type Step = 'username' | 'displayName' | 'rules';
type Availability = 'idle' | 'checking' | 'free' | 'taken';

const CHECK_DELAY_MS = 400;

/** ROADMAP J1: username → display name → rules → home. One screen, three steps. */
export default function Onboarding() {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>('username');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [availability, setAvailability] = useState<Availability>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameOk = isValidUsername(username);

  // A hint while typing, nothing more: the server decides when the profile is claimed.
  useEffect(() => {
    if (!usernameOk) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      isUsernameTaken(username)
        .then((taken) => {
          if (!cancelled) setAvailability(taken ? 'taken' : 'free');
        })
        .catch(() => {
          if (!cancelled) setAvailability('idle');
        });
    }, CHECK_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, usernameOk]);

  function onChangeUsername(text: string) {
    const next = normalizeUsername(text);
    setUsername(next);
    setError(null);
    setAvailability(isValidUsername(next) ? 'checking' : 'idle');
  }

  function goToDisplayName() {
    if (!displayName) setDisplayName(username);
    setStep('displayName');
  }

  async function createProfile() {
    setSubmitting(true);
    setError(null);
    try {
      const profile = await claimProfile({
        username,
        displayName: normalizeDisplayName(displayName),
        rulesVersion: RULES_VERSION,
      });
      // The root layout's guard sees the profile and swaps this screen for the tabs.
      queryClient.setQueryData(MY_PROFILE_KEY, profile);
    } catch (e) {
      setSubmitting(false);
      const code = e instanceof ApiError ? e.code : 'internal';
      if (code === 'username_taken' || code === 'invalid_username') {
        setAvailability(code === 'username_taken' ? 'taken' : 'idle');
        setError(
          code === 'username_taken'
            ? 'That username is taken. Pick another one.'
            : "That username isn't allowed. Pick another one.",
        );
        setStep('username');
      } else if (code === 'invalid_display_name') {
        setError("That display name isn't allowed. Try another one.");
        setStep('displayName');
      } else if (code === 'rules_version_mismatch') {
        setError('The rules were updated. Update the app and try again.');
      } else if (code === 'network') {
        setError("Can't reach Versus. Check your connection and try again.");
      } else {
        setError('Something went wrong. Please try again.');
      }
    }
  }

  const canContinueUsername = usernameOk && availability !== 'taken';
  const displayNameOk = isValidDisplayName(displayName);
  const stepNumber = step === 'username' ? 1 : step === 'displayName' ? 2 : 3;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.progress} accessible accessibilityLabel={`Step ${stepNumber} of 3`}>
          {[1, 2, 3].map((n) => (
            <View key={n} style={[styles.segment, n <= stepNumber && styles.segmentOn]} />
          ))}
        </View>

        {step === 'username' ? (
          <>
            <Text style={form.title} accessibilityRole="header">
              Pick a username
            </Text>
            <Text style={form.subtitle}>
              Friends find you by it. 3 to 20 characters: lowercase letters, numbers and
              underscores. You can&apos;t change it later.
            </Text>
            <TextInput
              style={form.input}
              value={username}
              onChangeText={onChangeUsername}
              placeholder="username"
              placeholderTextColor={placeholderColor}
              accessibilityLabel="Username"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username-new"
              maxLength={USERNAME_MAX_LENGTH}
              autoFocus
              returnKeyType="next"
              onSubmitEditing={() => canContinueUsername && goToDisplayName()}
              testID="username-input"
            />
            <UsernameHint username={username} valid={usernameOk} availability={availability} />
            {error ? (
              <Text style={form.error} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <PrimaryButton
              label="Continue"
              onPress={goToDisplayName}
              disabled={!canContinueUsername}
              testID="username-continue"
            />
            {/* The only way out for someone who signed in with the wrong email. */}
            <Pressable
              style={form.linkButton}
              onPress={() => void signOut().catch(() => setError("Couldn't sign out. Try again."))}
              accessibilityRole="button"
              testID="onboarding-sign-out"
            >
              <Text style={form.linkText}>Use a different email</Text>
            </Pressable>
          </>
        ) : null}

        {step === 'displayName' ? (
          <>
            <Text style={form.title} accessibilityRole="header">
              What should we call you?
            </Text>
            <Text style={form.subtitle}>
              Your display name is shown to friends. You can change it any time.
            </Text>
            <TextInput
              style={form.input}
              value={displayName}
              onChangeText={(text) => {
                setDisplayName(text);
                setError(null);
              }}
              placeholder="Display name"
              placeholderTextColor={placeholderColor}
              accessibilityLabel="Display name"
              autoComplete="name"
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              autoFocus
              returnKeyType="next"
              onSubmitEditing={() => displayNameOk && setStep('rules')}
              testID="display-name-input"
            />
            {error ? (
              <Text style={form.error} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <PrimaryButton
              label="Continue"
              onPress={() => setStep('rules')}
              disabled={!displayNameOk}
              testID="display-name-continue"
            />
            <BackButton onPress={() => setStep('username')} />
          </>
        ) : null}

        {step === 'rules' ? (
          <>
            <Text style={form.title} accessibilityRole="header">
              Before you play
            </Text>
            <Card style={styles.rules}>
              <RulesSummary />
            </Card>
            <Link href="/rules" style={form.linkText}>
              Read the full rules
            </Link>
            <Text style={form.subtitle} testID="rules-accept-note">
              By continuing you accept the rules (version {RULES_VERSION}).
            </Text>
            {error ? (
              <Text style={form.error} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <PrimaryButton
              label="I agree, create my profile"
              onPress={createProfile}
              disabled={submitting}
              busy={submitting}
              testID="create-profile"
            />
            {submitting ? null : <BackButton onPress={() => setStep('displayName')} />}
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function UsernameHint(props: { username: string; valid: boolean; availability: Availability }) {
  const { username, valid, availability } = props;
  if (!username) return null;
  if (!valid) {
    return (
      <Text style={styles.hint}>
        {username.length < 3
          ? 'At least 3 characters.'
          : 'Only lowercase letters, numbers and underscores.'}
      </Text>
    );
  }
  if (availability === 'taken') {
    return (
      <Text style={form.error} accessibilityRole="alert">
        @{username} is taken.
      </Text>
    );
  }
  if (availability === 'free') return <Text style={styles.ok}>@{username} is available.</Text>;
  if (availability === 'checking') return <Text style={styles.hint}>Checking…</Text>;
  return null;
}

function PrimaryButton(props: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  busy?: boolean;
  testID: string;
}) {
  return (
    <Button
      label={props.label}
      onPress={props.onPress}
      disabled={props.disabled && !props.busy}
      busy={props.busy}
      testID={props.testID}
    />
  );
}

function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable style={form.linkButton} onPress={onPress} accessibilityRole="button">
      <Text style={form.linkText}>Back</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.paper },
  container: { flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.md },
  progress: { flexDirection: 'row', gap: 6, marginBottom: space.sm },
  segment: { flex: 1, height: 6, borderRadius: radius.pill, backgroundColor: colors.line },
  segmentOn: { backgroundColor: colors.you },
  rules: { paddingVertical: space.lg },
  hint: text.small,
  ok: text.ok,
});
