import { settleAmounts } from '@versus/game-core';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/api-error';
import { forfeitMatch } from '@/api/matches';
import { clientGame } from '@/games/registry';
import { useMatch, useProfiles, useRefreshMatches } from '@/hooks/use-matches';
import { useMatchRound } from '@/hooks/use-match-round';
import { formatDeadline } from '@/lib/format-time';
import { challengeErrorMessage, matchRoute } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Playing my round of a match. The clock only starts when I press Start, the countdown and the
// timer follow the server's clock, and the app sends inputs only: the score is the server's.
export default function MatchScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' && UUID.test(params.id) ? params.id : null;
  if (id === null) return <Missing />;
  return <Match id={id} />;
}

function Missing() {
  return (
    <View style={styles.center}>
      <Text style={styles.note} testID="match-missing">
        This match isn&apos;t there any more.
      </Text>
    </View>
  );
}

function Match({ id }: { id: string }) {
  const router = useRouter();
  const match = useMatch(id);
  const view = match.data;
  const profiles = useProfiles(view ? [view.opponent.userId] : []);
  const refreshMatches = useRefreshMatches();
  const round = useMatchRound(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { phase, begin } = round;
  const inRound = phase !== 'idle';
  // Reopened in the middle of a round: pick it up where the server has it.
  const resume = view?.status === 'active' && view.me.status === 'playing' && phase === 'idle';
  useEffect(() => {
    if (resume) void begin();
  }, [resume, begin]);

  useEffect(() => {
    if (phase !== 'done') return;
    void refreshMatches().then(() => router.replace(`/match/${id}/results`));
    // Runs once, when the round is done.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  if (match.isError && !inRound) return <Missing />;
  if (!view) {
    return (
      <View style={styles.center}>
        <ActivityIndicator accessibilityLabel="Loading" />
      </View>
    );
  }
  // Not mine to play (any more): the challenge screen or the results screen has it.
  if (!inRound && !resume && matchRoute(view) !== `/match/${id}`) {
    return <Redirect href={matchRoute(view)} />;
  }

  const game = clientGame(view.gameId);
  const other = profiles.data?.get(view.opponent.userId);
  const otherName = other?.displayName ?? 'Player';

  if (!game) {
    return (
      <View style={styles.center}>
        <Text style={styles.note} testID="match-unknown-game">
          Update the app to play this game.
        </Text>
      </View>
    );
  }

  function confirmForfeit() {
    Alert.alert(
      'Forfeit this match?',
      `You lose your ${view?.stake}-coin stake and ${otherName} wins.`,
      [
        { text: 'Keep playing', style: 'cancel' },
        {
          text: 'Forfeit',
          style: 'destructive',
          onPress: () => {
            setBusy(true);
            setError(null);
            forfeitMatch(id)
              .then(() => refreshMatches())
              .then(() => router.replace(`/match/${id}/results`))
              .catch((e: unknown) => {
                setError(challengeErrorMessage(e instanceof ApiError ? e.code : 'internal'));
                setBusy(false);
              });
          },
        },
      ],
    );
  }

  function confirmLeave() {
    Alert.alert(
      'Leave this round?',
      'Your round keeps running on the server. Any time left is lost.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: () => router.back() },
      ],
    );
  }

  // ---- before the round: the brief. Nothing is timed until Start is pressed.
  if (!inRound) {
    const amounts = settleAmounts(view.stake);
    return (
      <View style={styles.brief}>
        <Text style={styles.title} testID="match-title">
          {game.name} vs {otherName}
        </Text>
        <View style={styles.card}>
          <Row label="Stake" value={`${formatCoins(view.stake)} coins each`} />
          <Row label="Pot" value={`${formatCoins(amounts.pot)} coins`} />
          <Row label="Winner receives" value={`${formatCoins(amounts.winnerReceives)} coins`} />
          {view.playBy ? <Row label="Play by" value={formatDeadline(view.playBy)} /> : null}
        </View>
        <Text style={styles.howTo}>{game.howTo}</Text>
        <Text style={styles.note}>
          Your clock starts 3 seconds after you press Start. You get one round.
          {view.opponent.status === 'finished' ? ` ${otherName} has already played.` : ''}
        </Text>
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Pressable
          style={({ pressed }) => [styles.button, (pressed || busy) && styles.pressed]}
          onPress={() => void begin()}
          disabled={busy}
          accessibilityRole="button"
          testID="match-start"
        >
          <Text style={styles.buttonText}>Start</Text>
        </Pressable>
        <Pressable
          style={styles.link}
          onPress={confirmForfeit}
          disabled={busy}
          accessibilityRole="button"
          testID="match-forfeit"
        >
          <Text style={styles.dangerText}>Forfeit</Text>
        </Pressable>
      </View>
    );
  }

  // ---- the round. Going back is off while the clock runs; Leave asks first.
  const timed = phase === 'countdown' || phase === 'playing';
  const r = round.round;
  return (
    <View style={styles.round}>
      <Stack.Screen options={{ headerBackVisible: !timed, gestureEnabled: !timed }} />
      {phase === 'loading' ? <ActivityIndicator accessibilityLabel="Starting" /> : null}

      {phase === 'countdown' && r ? (
        <View style={styles.center}>
          <Text style={styles.countdown} testID="match-countdown" accessibilityLiveRegion="polite">
            {Math.max(1, Math.ceil((r.startsAtMs - round.now) / 1000))}
          </Text>
          <Text style={styles.note}>Get ready</Text>
        </View>
      ) : null}

      {phase === 'playing' && r ? (
        <game.Renderer
          publicConfig={r.publicConfig}
          publicState={r.publicState}
          score={r.score}
          startsAtMs={r.startsAtMs}
          endsAtMs={r.endsAtMs}
          nowMs={round.nowMs}
          act={round.act}
        />
      ) : null}

      {phase === 'syncing' || phase === 'done' ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.note} testID="match-syncing">
            Checking your score…
          </Text>
        </View>
      ) : null}

      {phase === 'error' ? (
        <View style={styles.center}>
          <Text style={styles.title}>Connection lost</Text>
          <Text style={styles.note}>
            If your round has started, it keeps running on the server. Trying again never restarts
            the clock.
          </Text>
          <Pressable
            style={({ pressed }) => [styles.button, styles.wide, pressed && styles.pressed]}
            onPress={() => void begin()}
            accessibilityRole="button"
            testID="match-retry"
          >
            <Text style={styles.buttonText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}

      {timed ? (
        <Pressable
          style={styles.link}
          onPress={confirmLeave}
          accessibilityRole="button"
          testID="match-leave"
        >
          <Text style={styles.linkText}>Leave</Text>
        </Pressable>
      ) : null}
    </View>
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

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  brief: { flex: 1, padding: 24, gap: 12, justifyContent: 'center' },
  round: { flex: 1, paddingBottom: 24 },
  title: { fontSize: 26, fontWeight: '700', textAlign: 'center' },
  card: { borderRadius: 12, borderWidth: 1, borderColor: '#D1D1D6', paddingHorizontal: 16 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
    alignItems: 'center',
  },
  rowLabel: { fontSize: 16, opacity: 0.6 },
  rowValue: { fontSize: 16, fontWeight: '600' },
  howTo: { fontSize: 17, textAlign: 'center', marginTop: 4 },
  note: { fontSize: 15, opacity: 0.7, textAlign: 'center' },
  error: { color: '#C62828', fontSize: 15, textAlign: 'center' },
  countdown: { fontSize: 120, fontWeight: '700', fontVariant: ['tabular-nums'] },
  button: {
    minHeight: 52,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#208AEF',
    marginTop: 8,
  },
  wide: { alignSelf: 'stretch' },
  pressed: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 16, color: '#208AEF' },
  dangerText: { fontSize: 16, color: '#C62828', fontWeight: '600' },
});
