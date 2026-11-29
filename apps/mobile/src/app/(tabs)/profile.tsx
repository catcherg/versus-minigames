import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { updateDisplayName } from '@/api/profile';
import { authStyles as form } from '@/auth/auth-styles';
import { useMatches } from '@/hooks/use-matches';
import { MY_PROFILE_KEY, useMyProfile } from '@/hooks/use-my-profile';
import { useWalletBalance } from '@/hooks/use-wallet';
import { matchRecord } from '@/lib/match-stats';
import { formatCoins } from '@/lib/wallet';
import { signOut } from '@/lib/sign-out';
import { colors, space, text, type } from '@/theme';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { Card, Divider, FactRow, SectionTitle } from '@/ui/card';
import { StatStrip } from '@/ui/stats';
import { DISPLAY_NAME_MAX_LENGTH, isValidDisplayName, normalizeDisplayName } from '@/lib/username';

export default function Profile() {
  const queryClient = useQueryClient();
  const profile = useMyProfile().data;
  const matches = useMatches();
  const balance = useWalletBalance();
  // Null until the user edits: the field then shows the saved name.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  if (!profile) return null; // The root layout only shows the tabs once the profile exists.

  const record = matchRecord(matches.data ?? []);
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
      style={styles.screen}
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.who}>
        <Avatar name={profile.displayName} size={72} tone="you" />
        <View style={styles.whoText}>
          <Text style={type.title} numberOfLines={1}>
            {profile.displayName}
          </Text>
          <Text style={type.bodySoft} testID="profile-username">
            @{profile.username}
          </Text>
        </View>
      </View>

      <View>
        <SectionTitle>Your record</SectionTitle>
        <Card testID="profile-record">
          <StatStrip
            stats={[
              { label: 'Played', value: String(record.played) },
              { label: 'Won', value: String(record.won) },
              { label: 'Lost', value: String(record.lost) },
              { label: 'Draws', value: String(record.drawn) },
            ]}
          />
          <Divider />
          <FactRow
            label="Coins"
            value={balance.data === undefined ? '—' : formatCoins(balance.data)}
          />
          <Divider />
          <FactRow
            label="Won or lost in matches"
            value={`${formatCoins(record.coins, { signed: true })} coins`}
          />
        </Card>
      </View>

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
      <Button
        label="Save name"
        onPress={() => void save()}
        disabled={!canSave && !saving}
        busy={saving}
        testID="profile-save"
      />
      {message ? (
        <Text
          style={message.kind === 'ok' ? type.ok : type.error}
          accessibilityRole={message.kind === 'ok' ? 'text' : 'alert'}
        >
          {message.text}
        </Text>
      ) : null}

      <Card style={styles.menu}>
        <Link href="/rules" style={styles.menuLink}>
          Rules
        </Link>
        <Divider />
        <Button
          label="Sign out"
          variant="danger"
          onPress={() => void onSignOut()}
          testID="sign-out"
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.paper },
  container: { padding: space.xl, gap: space.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginBottom: space.sm },
  whoText: { flex: 1 },
  field: { gap: 6 },
  label: text.small,
  menu: { marginTop: space.xl },
  menuLink: { ...text.label, paddingVertical: space.lg },
});
