import { settleAmounts } from '@versus/game-core';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import { ApiError } from '@/api/api-error';
import { forfeitMatch } from '@/api/matches';
import { clientGame } from '@/games/registry';
import { useMatch, useMatches, useProfiles, useRefreshMatches } from '@/hooks/use-matches';
import { useMatchRound } from '@/hooks/use-match-round';
import { formatDeadline } from '@/lib/format-time';
import { headToHeadLine, matchRecord } from '@/lib/match-stats';
import { challengeErrorMessage, matchRoute } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';
import { colors, fonts, layout, space, text, type } from '@/theme';
import { BoutCard } from '@/ui/bout-card';
import { Button } from '@/ui/button';
import { Card, Divider, FactRow } from '@/ui/card';

// Each countdown number lands: a short settle from slightly small, never from nothing.
const COUNT_IN = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }] },
  100: { opacity: 1, transform: [{ scale: 1 }] },
}).duration(180);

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
    <View style={layout.center}>
      <Text style={styles.centerNote} testID="match-missing">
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
  const allMatches = useMatches();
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
      <View style={layout.center}>
        <ActivityIndicator accessibilityLabel="Loading" color={colors.youText} />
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
      <View style={layout.center}>
        <Text style={styles.centerNote} testID="match-unknown-game">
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
    const versus = matchRecord(allMatches.data ?? [], view.opponent.userId);
    return (
      <View style={styles.brief}>
        <BoutCard
          me={{ name: 'You' }}
          them={{ name: otherName }}
          accessibilityLabel={`You against ${otherName}`}
        />
        <Text style={type.title} testID="match-title">
          {game.name} vs {otherName}
        </Text>
        <Text style={type.body}>{game.howTo}</Text>
        {versus.played > 0 ? (
          <Text style={type.bodySoft}>{headToHeadLine(versus, otherName)} so far.</Text>
        ) : null}
        <Card>
          <FactRow label="Stake" value={`${formatCoins(view.stake)} coins each`} />
          <Divider />
          <FactRow label="Pot" value={`${formatCoins(amounts.pot)} coins`} />
          <Divider />
          <FactRow
            label="Winner receives"
            value={`${formatCoins(amounts.winnerReceives)} coins`}
            strong
          />
          {view.playBy ? <Divider /> : null}
          {view.playBy ? <FactRow label="Play by" value={formatDeadline(view.playBy)} /> : null}
        </Card>
        <Text style={styles.note}>
          Your clock starts 3 seconds after you press Start. You get one round.
          {view.opponent.status === 'finished' ? ` ${otherName} has already played.` : ''}
        </Text>
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button label="Start" onPress={() => void begin()} disabled={busy} testID="match-start" />
          <Button
            label="Forfeit"
            variant="danger"
            onPress={confirmForfeit}
            disabled={busy}
            testID="match-forfeit"
          />
        </View>
      </View>
    );
  }

  // ---- the round. Going back is off while the clock runs; Leave asks first.
  const timed = phase === 'countdown' || phase === 'playing';
  const r = round.round;
  return (
    <View style={styles.round}>
      <Stack.Screen options={{ headerBackVisible: !timed, gestureEnabled: !timed }} />
      {phase === 'loading' ? (
        <View style={layout.center}>
          <ActivityIndicator accessibilityLabel="Starting" color={colors.youText} />
        </View>
      ) : null}

      {phase === 'countdown' && r ? (
        <View style={styles.center}>
          <Animated.Text
            // A new key per number, so each one plays the entrance.
            key={Math.max(1, Math.ceil((r.startsAtMs - round.now) / 1000))}
            entering={COUNT_IN}
            style={styles.countdown}
            testID="match-countdown"
            accessibilityLiveRegion="polite"
          >
            {Math.max(1, Math.ceil((r.startsAtMs - round.now) / 1000))}
          </Animated.Text>
          <Text style={type.heading}>Get ready</Text>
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
          <ActivityIndicator color={colors.youText} />
          <Text style={styles.centerNote} testID="match-syncing">
            Checking your score…
          </Text>
        </View>
      ) : null}

      {phase === 'error' ? (
        <View style={styles.center}>
          <Text style={type.title}>Connection lost</Text>
          <Text style={styles.centerNote}>
            If your round has started, it keeps running on the server. Trying again never restarts
            the clock.
          </Text>
          <Button label="Try again" onPress={() => void begin()} testID="match-retry" />
        </View>
      ) : null}

      {timed ? (
        <Button label="Leave" variant="ghost" onPress={confirmLeave} testID="match-leave" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    gap: space.md,
  },
  brief: { flex: 1, padding: space.xl, gap: space.lg, backgroundColor: colors.paper },
  actions: { marginTop: 'auto', gap: space.xs },
  round: { flex: 1, paddingBottom: space.xl, backgroundColor: colors.paper },
  note: text.small,
  centerNote: { ...text.bodySoft, textAlign: 'center' },
  error: text.error,
  countdown: {
    fontFamily: fonts.display,
    fontSize: 180,
    lineHeight: 200,
    color: colors.youText,
    fontVariant: ['tabular-nums'],
    paddingRight: 16,
  },
});
