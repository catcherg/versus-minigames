// DEMO SLICE (demo/mvp): pick a stake and send a Tap Race challenge.
import { settleAmounts } from '@versus/game-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/api-error';
import { createChallenge } from '@/api/matches';
import { authStyles as form } from '@/auth/auth-styles';
import { useBalance } from '@/hooks/use-matches';

const STAKES = [10, 25, 50, 100, 250] as const;

function friendlyError(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'internal';
  if (code === 'insufficient_funds') return "You don't have enough coins for that stake.";
  if (code === 'not_friends') return 'You can only challenge friends.';
  if (code === 'network') return "Can't reach Versus. Check your connection.";
  return 'Something went wrong. Please try again.';
}

export default function NewChallenge() {
  const { friendId, name } = useLocalSearchParams<{ friendId: string; name?: string }>();
  const balance = useBalance();
  const [stake, setStake] = useState<number>(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { pot, fee, winnerReceives } = settleAmounts(stake);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await createChallenge(friendId, stake);
      router.dismissTo('/');
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      <Text style={form.title}>Challenge {name ?? 'your friend'}</Text>
      <Text style={form.subtitle}>
        Tap Race: tap as many times as you can in 5 seconds. You both stake the same amount.
      </Text>

      <Text style={styles.label}>Stake</Text>
      <View style={styles.chips}>
        {STAKES.map((s) => (
          <Pressable
            key={s}
            style={[styles.chip, s === stake && styles.chipOn]}
            onPress={() => setStake(s)}
            accessibilityRole="button"
            accessibilityState={{ selected: s === stake }}
            accessibilityLabel={`Stake ${s} coins`}
            testID={`stake-${s}`}
          >
            <Text style={[styles.chipText, s === stake && styles.chipTextOn]}>{s}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.card}>
        <Line label="Pot (2 × stake)" value={`${pot}`} />
        <Line label="Platform fee (10%)" value={`${fee}`} />
        <Line label="Winner receives" value={`${winnerReceives}`} />
        <Line label="Your balance" value={balance.data == null ? '…' : `${balance.data}`} />
      </View>
      <Text style={styles.note}>Coins are virtual and have no cash value.</Text>

      {error ? <Text style={form.error}>{error}</Text> : null}
      <Pressable
        style={({ pressed }) => [
          form.button,
          busy && form.buttonDisabled,
          pressed && form.buttonPressed,
        ]}
        onPress={() => void send()}
        disabled={busy}
        accessibilityRole="button"
        testID="send-challenge"
      >
        <Text style={form.buttonText}>Send challenge · lock {stake} coins</Text>
      </Pressable>
    </ScrollView>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  label: { fontSize: 15, fontWeight: '600', opacity: 0.7 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minWidth: 56,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: '#208AEF' },
  chipText: { fontSize: 17, fontWeight: '600', color: '#208AEF' },
  chipTextOn: { color: '#FFFFFF' },
  card: { borderRadius: 12, backgroundColor: '#F2F2F7', padding: 14, gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  lineLabel: { fontSize: 16, color: '#3C3C43' },
  lineValue: { fontSize: 16, fontWeight: '600', color: '#000000', fontVariant: ['tabular-nums'] },
  note: { fontSize: 13, opacity: 0.6 },
});
