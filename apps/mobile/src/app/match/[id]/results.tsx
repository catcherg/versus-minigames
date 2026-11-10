// DEMO SLICE (demo/mvp): result of one match. Every number shown comes from the server.
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { authStyles as form } from '@/auth/auth-styles';
import { BALANCE_KEY, MATCHES_KEY, useBalance, useMatch, useMyId } from '@/hooks/use-matches';
import { outcomeFor, signed } from '@/lib/match-view';

const HEADLINE = { won: 'You won!', lost: 'You lost', draw: "It's a draw" } as const;

export default function MatchResults() {
  const { id, score } = useLocalSearchParams<{ id: string; score?: string }>();
  const myId = useMyId();
  const match = useMatch(id);
  const balance = useBalance();
  const queryClient = useQueryClient();
  const outcome = match.data && myId ? outcomeFor(match.data, myId) : null;
  const settled = outcome !== null;

  useEffect(() => {
    if (!settled) return;
    void queryClient.invalidateQueries({ queryKey: BALANCE_KEY });
    void queryClient.invalidateQueries({ queryKey: MATCHES_KEY });
  }, [settled, queryClient]);

  const done = (
    <Pressable
      style={[form.button, styles.wide]}
      onPress={() => router.dismissTo('/')}
      accessibilityRole="button"
      testID="results-done"
    >
      <Text style={form.buttonText}>Done</Text>
    </Pressable>
  );

  if (!outcome) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={form.title}>Round finished</Text>
        {score ? <Text style={styles.body}>Your score: {score} taps</Text> : null}
        <Text style={styles.body}>
          Waiting for your opponent to play. Their score stays hidden until then.
        </Text>
        {done}
      </View>
    );
  }

  return (
    <View style={styles.center}>
      <Text style={[form.title, styles[outcome.kind]]} testID="result-headline">
        {HEADLINE[outcome.kind]}
      </Text>
      <Text style={styles.scores} testID="result-scores">
        {outcome.myScore} – {outcome.theirScore}
      </Text>
      <Text style={styles.body}>you – opponent (taps counted by the server)</Text>

      <View style={styles.card}>
        <Line label="Stake (each)" value={`${match.data?.stake ?? 0}`} />
        <Line label="Pot" value={`${outcome.pot}`} />
        <Line label="Platform fee (10%)" value={`${outcome.fee}`} />
        <Line label="Your coins" value={signed(outcome.coinChange)} strong testID="coin-change" />
        <Line
          label="New balance"
          value={balance.data == null ? '…' : `${balance.data}`}
          testID="new-balance"
        />
      </View>
      {done}
    </View>
  );
}

function Line(props: { label: string; value: string; strong?: boolean; testID?: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{props.label}</Text>
      <Text style={[styles.lineValue, props.strong && styles.strong]} testID={props.testID}>
        {props.value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  body: { fontSize: 16, opacity: 0.7, textAlign: 'center' },
  wide: { alignSelf: 'stretch', marginTop: 12 },
  scores: { fontSize: 56, fontWeight: '800', fontVariant: ['tabular-nums'] },
  won: { color: '#1B7F3B' },
  lost: { color: '#C62828' },
  draw: { color: '#000000' },
  card: {
    alignSelf: 'stretch',
    borderRadius: 12,
    backgroundColor: '#F2F2F7',
    padding: 14,
    gap: 8,
  },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  lineLabel: { fontSize: 16, color: '#3C3C43' },
  lineValue: { fontSize: 16, fontWeight: '600', color: '#000000', fontVariant: ['tabular-nums'] },
  strong: { fontSize: 20, fontWeight: '800' },
});
