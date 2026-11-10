import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { updateDisplayName } from '@/api/profile';
import { authStyles as form } from '@/auth/auth-styles';
import { MY_PROFILE_KEY, useMyProfile } from '@/hooks/use-my-profile';
import { signOut } from '@/lib/sign-out';
import { DISPLAY_NAME_MAX_LENGTH, isValidDisplayName, normalizeDisplayName } from '@/lib/username';

export default function Profile() {
  const queryClient = useQueryClient();
  const profile = useMyProfile().data;
  // Null until the user edits: the field then shows the saved name.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  if (!profile) return null; // The root layout only shows the tabs once the profile exists.

  const value = draft ?? profile.displayName;
  const changed = normalizeDisplayName(value) !== profile.displayName;
  const canSave = changed && isValidDisplayName(value) && !saving;

  async function save() {
    if (!profile || !canSave) return;
    setSaving(true);
    setMessage(null);
    try {
      // The display name is one of the two fields RLS lets a user write directly (ROADMAP §7).
      const updated = await updateDisplayName(profile.id, normalizeDisplayName(value));
      queryClient.setQueryData(MY_PROFILE_KEY, updated);
      setDraft(null);
      setMessage({ kind: 'ok', text: 'Saved.' });
    } catch {
      setMessage({ kind: 'error', text: "Couldn't save. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  async function onSignOut() {
    setMessage(null);
    try {
      await signOut();
    } catch {
      setMessage({
        kind: 'error',
        text: "Couldn't sign out. Check your connection and try again.",
      });
    }
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.username} testID="profile-username">
        @{profile.username}
      </Text>

      <View style={styles.field}>
        <Text style={styles.label}>Display name</Text>
        <TextInput
          style={form.input}
          value={value}
          onChangeText={(text) => {
            setDraft(text);
            setMessage(null);
          }}
          accessibilityLabel="Display name"
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          autoComplete="name"
          returnKeyType="done"
          onSubmitEditing={save}
          editable={!saving}
          testID="profile-display-name"
        />
      </View>
      <Pressable
        style={({ pressed }) => [
          form.button,
          !canSave && form.buttonDisabled,
          pressed && form.buttonPressed,
        ]}
        onPress={save}
        disabled={!canSave}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave, busy: saving }}
        testID="profile-save"
      >
        {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={form.buttonText}>Save</Text>}
      </Pressable>
      {message ? (
        <Text
          style={message.kind === 'ok' ? styles.ok : form.error}
          accessibilityRole={message.kind === 'ok' ? 'text' : 'alert'}
        >
          {message.text}
        </Text>
      ) : null}

      <Link href="/rules" style={[form.linkText, styles.rules]}>
        Rules
      </Link>
      <Pressable
        style={form.linkButton}
        onPress={onSignOut}
        accessibilityRole="button"
        testID="sign-out"
      >
        <Text style={styles.signOut}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  username: { fontSize: 24, fontWeight: '700' },
  field: { gap: 6, marginTop: 8 },
  label: { fontSize: 14, opacity: 0.7 },
  ok: { fontSize: 15, color: '#2E7D32' },
  rules: { marginTop: 24, textAlign: 'center' },
  signOut: { fontSize: 17, color: '#C62828', fontWeight: '600' },
});
