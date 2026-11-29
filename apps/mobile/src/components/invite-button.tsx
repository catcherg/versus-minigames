import { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/api-error';
import { createInvite } from '@/api/invites';
import { type } from '@/theme';
import { Button } from '@/ui/button';

/**
 * Creates an invite link and opens the system share sheet, so it can go to any contact through
 * Messages, WhatsApp and so on. The link is single-use and lasts 7 days.
 */
export function InviteButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function invite() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await createInvite();
      // The link is part of the message, so it also survives apps that drop the `url` field.
      await Share.share({ message: `Add me on Versus: ${url}` });
    } catch (e) {
      // Closing the share sheet is not an error; only a failed link creation is.
      if (e instanceof ApiError) {
        setError(
          e.code === 'network'
            ? "Can't reach Versus. Check your connection and try again."
            : "Couldn't create an invite link. Please try again.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Button
        label="Invite a friend with a link"
        variant="secondary"
        onPress={() => void invite()}
        busy={busy}
        testID="invite-button"
      />
      {error ? (
        <Text style={type.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 6 } });
