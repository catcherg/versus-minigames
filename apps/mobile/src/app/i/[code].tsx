import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/api-error';
import { acceptInvite } from '@/api/invites';
import type { PublicProfile } from '@/api/types';
import { authStyles as form } from '@/auth/auth-styles';
import { useSession } from '@/auth/session-provider';
import { FRIENDS_KEY } from '@/hooks/use-friends';
import { useMyProfile } from '@/hooks/use-my-profile';
import { normalizeInviteCode } from '@/lib/invite-code';
import { pendingInvite } from '@/stores/pending-invite-store';

/** True when asking again cannot help, so the stored invite should be forgotten. */
function isFinal(error: unknown): boolean {
  return error instanceof ApiError && error.code !== 'network' && error.code !== 'internal';
}

function friendlyError(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'internal';
  switch (code) {
    case 'invite_expired':
      return 'This invite has expired. Ask for a new one.';
    case 'invite_used':
      return 'This invite was already used by someone else. Ask for a new one.';
    case 'invite_not_found':
      return "This invite link doesn't work. Ask for a new one.";
    case 'own_invite':
      return 'This is your own invite. Send it to a friend.';
    case 'network':
      return "Can't reach Versus. Check your connection and try again.";
    default:
      return 'Something went wrong. Please try again.';
  }
}

/**
 * Opened by an invite link (https://<invite host>/i/<code> or versus://i/<code>). It sits outside
 * every guard, so the link works whether the person is signed out, mid-onboarding or signed in.
 */
export default function Invite() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const auth = useSession();
  const profile = useMyProfile();
  const code = normalizeInviteCode(useLocalSearchParams<{ code: string }>().code);

  const [accepting, setAccepting] = useState(false);
  const [inviter, setInviter] = useState<PublicProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signedIn = auth.status === 'signedIn';
  const hasProfile = signedIn && profile.data != null;

  /** Leaves this screen for wherever the person belongs right now. */
  function leave(to: '/' | '/sign-in' | '/onboarding' | '/friends') {
    router.dismissTo(to);
  }

  async function saveAndContinue(to: '/sign-in' | '/onboarding') {
    if (code) await pendingInvite.set(code);
    leave(to);
  }

  // Accepting is always an explicit tap: opening a link never changes anything by itself.
  async function accept() {
    if (!code) return;
    setAccepting(true);
    setError(null);
    try {
      const result = await acceptInvite(code);
      setInviter(result.inviter);
      await pendingInvite.clear();
      await queryClient.invalidateQueries({ queryKey: FRIENDS_KEY });
    } catch (e) {
      setError(friendlyError(e));
      if (isFinal(e)) await pendingInvite.clear();
    } finally {
      setAccepting(false);
    }
  }

  async function notNow() {
    await pendingInvite.clear();
    leave('/');
  }

  if (!code) {
    return (
      <Screen title="This invite link looks broken">
        <Text style={styles.body}>Ask the person who sent it for a new one.</Text>
        <Primary
          label="Close"
          onPress={() => leave(signedIn ? '/' : '/sign-in')}
          testID="invite-close"
        />
      </Screen>
    );
  }

  if (inviter) {
    return (
      <Screen title={`You and @${inviter.username} are now friends`}>
        <Text style={styles.body}>{inviter.displayName} is in your friends list.</Text>
        <Primary
          label="Go to Friends"
          onPress={() => leave('/friends')}
          testID="invite-go-friends"
        />
      </Screen>
    );
  }

  if (!signedIn) {
    return (
      <Screen title="You've been invited to Versus">
        <Text style={styles.body}>
          Sign in to accept your invite. We&apos;ll bring you back here.
        </Text>
        <Primary
          label="Sign in to accept"
          onPress={() => void saveAndContinue('/sign-in')}
          testID="invite-sign-in"
        />
      </Screen>
    );
  }

  if (!hasProfile) {
    return (
      <Screen title="You've been invited to Versus">
        <Text style={styles.body}>
          Pick a username first. We&apos;ll bring you back here to accept your invite.
        </Text>
        <Primary
          label="Set up my profile"
          onPress={() => void saveAndContinue('/onboarding')}
          testID="invite-onboarding"
        />
      </Screen>
    );
  }

  return (
    <Screen title="You've been invited to be friends on Versus">
      <Text style={styles.body}>Accept to add the person who sent this link to your friends.</Text>
      {error ? (
        <Text style={form.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Primary label="Accept invite" onPress={accept} busy={accepting} testID="invite-accept" />
      {accepting ? null : (
        <Pressable style={form.linkButton} onPress={notNow} accessibilityRole="button">
          <Text style={form.linkText}>Not now</Text>
        </Pressable>
      )}
    </Screen>
  );
}

function Screen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Primary(props: { label: string; onPress: () => void; busy?: boolean; testID: string }) {
  return (
    <Pressable
      style={({ pressed }) => [
        form.button,
        props.busy && form.buttonDisabled,
        pressed && form.buttonPressed,
      ]}
      onPress={props.onPress}
      disabled={props.busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.busy ?? false, busy: props.busy ?? false }}
      testID={props.testID}
    >
      {props.busy ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={form.buttonText}>{props.label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '700' },
  body: { fontSize: 16, opacity: 0.7, marginBottom: 8 },
});
