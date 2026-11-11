import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { MatchView } from '@/api/types';
import { clientGame } from '@/games/registry';
import { useMatch, useProfiles } from '@/hooks/use-matches';
import { matchRoute, outcomeFor } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** How the match ended, in words. Everything here was decided and recorded by the server. */
function headline(
  view: MatchView,
  otherUsername: string,
): { title: string; detail: string | null } {
  const outcome = outcomeFor(view);
  const reason = view.result?.reason;
  switch (view.status) {
    case 'active':
      return view.me.status === 'forfeited'
        ? { title: 'You forfeited', detail: null }
        : {
            title: `You scored ${view.me.score ?? 0}`,
            detail: `Waiting for @${otherUsername} to play. Their score stays hidden until the match is over.`,
          };
    case 'declined':
      return { title: 'Declined', detail: 'The stake went back to the challenger.' };
    case 'cancelled':
      return { title: 'Cancelled', detail: 'The stake went back to the challenger.' };
    case 'expired':
      return {
        title: 'Expired',
        detail: 'Nobody answered in 24 hours. The stake went back to the challenger.',
      };
    case 'void':
      return {
        title: 'Match void',
        detail: `Nobody played in time. Your ${view.stake} coins are back.`,
      };
    case 'settled':
      if (!outcome || outcome.kind === 'draw') {
        return { title: 'Draw', detail: 'Both stakes are returned in full. No fee.' };
      }
      if (outcome.kind === 'won') {
        return {
          title: 'You won',
          detail:
            reason === 'forfeit'
              ? `@${otherUsername} forfeited.`
              : reason === 'tiebreak'
                ? 'Won on the tiebreak.'
                : null,
        };
      }
      return {
        title: 'You lost',
        detail:
          reason === 'forfeit'
            ? 'You forfeited.'
            : reason === 'tiebreak'
              ? 'Lost on the tiebreak.'
              : null,
      };
    default:
      return { title: 'Match', detail: null };
  }
}

export default function Results() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' && UUID.test(params.id) ? params.id : null;
  const match = useMatch(id);
  const view = match.data;
  const profiles = useProfiles(view ? [view.opponent.userId] : []);

  // Realtime brings the result in when the other player finishes; this covers a dropped socket.
  const { refetch } = match;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  if (id === null || match.isError) {
    return (
      <View style={styles.center}>
        <Text style={styles.note} testID="results-missing">
          This match isn&apos;t there any more.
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
  // Still a challenge, or still my turn: those have their own screens.
  if (matchRoute(view) !== `/match/${id}/results`) return <Redirect href={matchRoute(view)} />;

  const other = profiles.data?.get(view.opponent.userId);
  const otherName = other?.displayName ?? 'Player';
  const otherUsername = other?.username ?? 'them';
  const outcome = outcomeFor(view);
  const { title, detail } = headline(view, otherUsername);
  const played = view.status === 'settled' || view.status === 'void';

  return (
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      <Text style={styles.sub}>
        {clientGame(view.gameId)?.name ?? view.gameId} vs {otherName}
      </Text>
      <Text style={styles.title} testID="results-title">
        {title}
      </Text>
      {detail ? <Text style={styles.note}>{detail}</Text> : null}

      {/* A match won by forfeit before anyone played has no scores to show. */}
      {view.status === 'settled' && (view.me.score !== null || view.opponent.score !== null) ? (
        <View
          style={styles.scores}
          accessible
          accessibilityLabel={`You ${view.me.score ?? 'no score'}, ${otherName} ${view.opponent.score ?? 'no score'}`}
        >
          <Score label="You" value={view.me.score} />
          <Score label={otherName} value={view.opponent.score} />
        </View>
      ) : null}

      {outcome && view.status === 'settled' ? (
        <View style={styles.card}>
          <Row
            label="Coins"
            value={
              outcome.coinChange === 0
                ? 'No change'
                : `${formatCoins(outcome.coinChange, { signed: true })} coins`
            }
            testID="results-coins"
          />
          {view.result ? (
            <Row
              label="Pot and fee"
              value={`Pot ${formatCoins(view.result.pot)} · fee ${formatCoins(view.result.fee)}`}
            />
          ) : null}
          {view.me.ratingBefore !== null && view.me.ratingAfter !== null ? (
            <Row
              label="Rating"
              value={`${view.me.ratingBefore} → ${view.me.ratingAfter}`}
              testID="results-rating"
            />
          ) : null}
        </View>
      ) : null}

      {played ? (
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          // Only the friend is carried over. The game and stake are picked again from scratch.
          onPress={() =>
            router.replace({
              pathname: '/challenge/new',
              params: { friendId: view.opponent.userId },
            })
          }
          accessibilityRole="button"
          testID="results-rematch"
        >
          <Text style={styles.buttonText}>Rematch</Text>
        </Pressable>
      ) : null}
      <Pressable
        style={styles.link}
        onPress={() => router.dismissTo('/')}
        accessibilityRole="button"
        testID="results-done"
      >
        <Text style={styles.linkText}>Done</Text>
      </Pressable>
    </ScrollView>
  );
}

function Score({ label, value }: { label: string; value: number | null }) {
  return (
    <View style={styles.score}>
      <Text style={styles.scoreValue}>{value ?? '—'}</Text>
      <Text style={styles.scoreLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function Row({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} testID={testID}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  container: { padding: 24, gap: 12 },
  sub: { fontSize: 15, opacity: 0.6, textAlign: 'center' },
  title: { fontSize: 40, fontWeight: '700', textAlign: 'center' },
  note: { fontSize: 16, opacity: 0.7, textAlign: 'center' },
  scores: { flexDirection: 'row', justifyContent: 'center', gap: 48, marginVertical: 8 },
  score: { alignItems: 'center', minWidth: 96 },
  scoreValue: { fontSize: 56, fontWeight: '700', fontVariant: ['tabular-nums'] },
  scoreLabel: { fontSize: 15, opacity: 0.6 },
  card: { borderRadius: 12, borderWidth: 1, borderColor: '#D1D1D6', paddingHorizontal: 16 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
    alignItems: 'center',
  },
  rowLabel: { fontSize: 16, opacity: 0.6 },
  rowValue: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  button: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#208AEF',
    marginTop: 12,
  },
  pressed: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 16, color: '#208AEF' },
});
