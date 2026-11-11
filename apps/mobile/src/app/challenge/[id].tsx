import { stakeGuardrail } from '@versus/game-core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '@/api/api-error';
import { cancelChallenge, respondChallenge } from '@/api/matches';
import { clientGame } from '@/games/registry';
import { useGames } from '@/hooks/use-games';
import { useMatchView, useProfiles, useRefreshMatches } from '@/hooks/use-matches';
import { useRatings } from '@/hooks/use-ratings';
import { formatDeadline } from '@/lib/format-time';
import { challengeErrorMessage, statusLine } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One challenge: answer it, cancel it, or see where it stands.
export default function ChallengeDetail() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' && UUID.test(params.id) ? params.id : null;

  const match = useMatchView(id);
  const view = match.data;
  const profiles = useProfiles(view ? [view.opponent.userId] : []);
  const games = useGames();
  const refreshMatches = useRefreshMatches();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const iAmOpponent = view ? view.me.userId === view.opponentId : false;
  const pending = view?.status === 'pending';
  // Only needed to warn before accepting a long shot. [challenger, me].
  const ratings = useRatings(
    view && pending && iAmOpponent ? view.gameId : null,
    view && pending && iAmOpponent ? [view.challengerId, view.me.userId] : null,
  );

  if (id === null || match.isError) {
    return (
      <View style={styles.center}>
        <Text style={styles.note} testID="challenge-missing">
          This challenge isn&apos;t there any more.
        </Text>
      </View>
    );
  }
  if (!view) {
    return (
      <View style={styles.center}>
        <ActivityIndicator accessibilityLabel="Loading" />
      </View>
    );
  }

  const other = profiles.data?.get(view.opponent.userId);
  const otherName = other?.displayName ?? 'Player';
  const otherUsername = other?.username ?? 'them';
  const gameName = clientGame(view.gameId)?.name ?? view.gameId;
  const gameRow = games.data?.find((g) => g.id === view.gameId);
  const guardrail =
    ratings.data && gameRow
      ? stakeGuardrail({
          a: ratings.data[0],
          b: ratings.data[1],
          minStake: gameRow.minStake,
          maxStake: gameRow.maxStake,
        })
      : null;

  async function run(action: () => Promise<unknown>, retryWithConfirm?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'internal';
      if (code === 'guardrail_confirmation_required' && retryWithConfirm) retryWithConfirm();
      else setError(challengeErrorMessage(code));
    } finally {
      // Refetch even after a failure: the challenge may have changed under us.
      await refreshMatches();
      setBusy(false);
    }
  }

  const accept = (confirmGuardrail: boolean) =>
    run(
      () =>
        respondChallenge(view.id, {
          accept: true,
          ...(confirmGuardrail ? { confirmGuardrail } : {}),
        }),
      confirmGuardrail ? undefined : confirmLongShot,
    );

  function confirmLongShot() {
    const chance = guardrail ? Math.round(guardrail.underdogWinProbability * 100) : null;
    Alert.alert(
      'This is a long shot',
      chance === null
        ? 'Your ratings are far apart. Accept anyway?'
        : `Your ratings are far apart: the lower-rated player wins about ${chance}% of the time. Accept anyway?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Accept', onPress: () => void accept(true) },
      ],
    );
  }

  function onAccept() {
    if (guardrail?.needsConfirmation) confirmLongShot();
    else void accept(false);
  }

  function onCancel() {
    Alert.alert('Cancel this challenge?', `Your ${view?.stake} coins come back to you.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel challenge',
        style: 'destructive',
        onPress: () =>
          void run(async () => {
            await cancelChallenge(view?.id ?? '');
            router.back();
          }),
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      <Text style={styles.title} testID="challenge-title">
        {pending && iAmOpponent ? `${otherName} challenges you` : `You vs ${otherName}`}
      </Text>
      <Text style={styles.sub}>@{otherUsername}</Text>

      <View style={styles.card}>
        <Row label="Game" value={gameName} />
        <Row label="Stake" value={`${formatCoins(view.stake)} coins each`} />
        {pending ? <Row label="Answer by" value={formatDeadline(view.respondBy)} /> : null}
        {view.status === 'active' && view.playBy ? (
          <Row label="Play by" value={formatDeadline(view.playBy)} />
        ) : null}
      </View>

      {/* An incoming challenge already says who is asking and by when, above. */}
      {pending && iAmOpponent ? null : (
        <Text style={styles.status} testID="challenge-status">
          {statusLine(view, otherUsername, formatDeadline)}
        </Text>
      )}

      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {pending && iAmOpponent ? (
        <>
          <Text style={styles.note}>
            Accepting locks {formatCoins(view.stake)} of your coins. The winner receives the pot
            minus the 10% fee.
          </Text>
          <Button label="Accept" onPress={onAccept} busy={busy} testID="challenge-accept" primary />
          <Button
            label="Decline"
            onPress={() => void run(() => respondChallenge(view.id, { accept: false }))}
            busy={busy}
            testID="challenge-decline"
          />
        </>
      ) : null}

      {pending && !iAmOpponent ? (
        <>
          <Text style={styles.note}>
            Your {formatCoins(view.stake)} coins are locked until {otherName} answers.
          </Text>
          <Button
            label="Cancel challenge"
            onPress={onCancel}
            busy={busy}
            testID="challenge-cancel"
            danger
          />
        </>
      ) : null}

      {view.status === 'active' ? (
        // Temporary: playing a round and the results screen arrive with the second half of
        // task 3.7. Until then this screen only shows where the match stands.
        <Text style={styles.note} testID="challenge-active-note">
          Both stakes are locked. Playing the round comes with the match screen.
        </Text>
      ) : null}
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Button(props: {
  label: string;
  onPress: () => void;
  busy: boolean;
  testID: string;
  primary?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        props.primary && styles.primary,
        (pressed || props.busy) && styles.pressed,
      ]}
      onPress={props.onPress}
      disabled={props.busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.busy }}
      testID={props.testID}
    >
      <Text
        style={[
          styles.buttonText,
          props.primary && styles.primaryText,
          props.danger && styles.dangerText,
        ]}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  container: { padding: 24, gap: 12 },
  title: { fontSize: 26, fontWeight: '700', textAlign: 'center' },
  sub: { fontSize: 15, opacity: 0.6, textAlign: 'center' },
  card: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D1D6',
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
    alignItems: 'center',
  },
  rowLabel: { fontSize: 16, opacity: 0.6 },
  rowValue: { fontSize: 16, fontWeight: '600' },
  status: { fontSize: 18, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  note: { fontSize: 15, opacity: 0.7, textAlign: 'center' },
  error: { color: '#C62828', fontSize: 15, textAlign: 'center' },
  button: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: '#208AEF' },
  pressed: { opacity: 0.5 },
  buttonText: { fontSize: 17, fontWeight: '600', color: '#208AEF' },
  primaryText: { color: '#FFFFFF' },
  dangerText: { color: '#C62828' },
});
