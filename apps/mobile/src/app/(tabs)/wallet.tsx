import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/api-error';
import { BalanceHeader } from '@/components/balance-header';
import { useLastRefillAt, useRefill, useWalletBalance, useWalletHistory } from '@/hooks/use-wallet';
import { formatCoins, type HistoryRow, historyLabel, refillState } from '@/lib/wallet';
import { colors, radius, space, text, type } from '@/theme';
import { Button } from '@/ui/button';
import { SectionTitle } from '@/ui/card';
import { SkeletonRows } from '@/ui/skeleton';

const NEED_FEWER = 'A refill is available when you have fewer than 50 coins.';

function formatWhen(date: Date): string {
  return `${date.toLocaleDateString()} at ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

function refillError(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'internal';
  if (code === 'refill_cooldown') return 'You already had a refill in the last 24 hours.';
  if (code === 'refill_not_needed') return NEED_FEWER;
  return "Couldn't get the refill. Check your connection and try again.";
}

function HistoryItem({ row }: { row: HistoryRow }) {
  const router = useRouter();
  const content = (
    <>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{historyLabel(row.kind, row.amount)}</Text>
        <Text style={styles.rowDate}>{formatWhen(new Date(row.createdAt))}</Text>
      </View>
      <Text style={[styles.rowAmount, row.amount < 0 ? styles.minus : styles.plus]}>
        {formatCoins(row.amount, { signed: true })}
      </Text>
    </>
  );
  // A coin movement that belongs to a match opens that match. The match screens send the
  // person on to the right stage (challenge, match or result).
  const { matchId } = row;
  if (!matchId) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => router.push(`/match/${matchId}/results`)}
      accessibilityRole="button"
      accessibilityHint="Opens the match"
      testID={`wallet-row-match-${row.id}`}
    >
      {content}
    </Pressable>
  );
}

export default function Wallet() {
  const balance = useWalletBalance();
  const history = useWalletHistory();
  const lastRefill = useLastRefillAt();
  const refill = useRefill();
  const [refreshing, setRefreshing] = useState(false);

  const refetchBalance = balance.refetch;
  const refetchHistory = history.refetch;
  const refetchLastRefill = lastRefill.refetch;
  const reload = useCallback(
    () => Promise.all([refetchBalance(), refetchHistory(), refetchLastRefill()]),
    [refetchBalance, refetchHistory, refetchLastRefill],
  );
  // Realtime keeps the balance fresh; this covers a dropped socket.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  async function onRefresh() {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  }

  const state =
    balance.data === undefined || lastRefill.data === undefined
      ? null
      : refillState(balance.data, lastRefill.data ? new Date(lastRefill.data) : null, new Date());

  const header = (
    <View style={styles.header}>
      <Text style={type.title} accessibilityRole="header">
        Wallet
      </Text>
      <BalanceHeader />
      <View style={styles.refill}>
        {state?.canRefill ? (
          <Button
            label="Get 500 coins"
            onPress={() => refill.mutate()}
            busy={refill.isPending}
            testID="wallet-refill"
          />
        ) : (
          <Text style={styles.refillNote} testID="wallet-refill-note">
            {state === null
              ? ' '
              : state.reason === 'cooldown'
                ? `Next refill: ${formatWhen(state.availableAt)}.`
                : NEED_FEWER}
          </Text>
        )}
        {refill.isError ? <Text style={styles.error}>{refillError(refill.error)}</Text> : null}
      </View>
      <SectionTitle>History</SectionTitle>
    </View>
  );

  return (
    <FlatList
      data={history.data ?? []}
      keyExtractor={(row) => String(row.id)}
      renderItem={({ item }) => <HistoryItem row={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        history.isPending ? (
          <SkeletonRows count={4} />
        ) : (
          <Text style={styles.empty}>
            {history.isError
              ? "Couldn't load your history. Pull down to try again."
              : 'No coin activity yet.'}
          </Text>
        )
      }
      style={styles.screen}
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          tintColor={colors.youText}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.paper },
  container: { padding: space.xl, gap: space.sm },
  header: { gap: space.lg },
  refill: { gap: space.sm, justifyContent: 'center' },
  refillNote: text.small,
  error: text.error,
  rowPressed: { opacity: 0.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  rowText: { flex: 1, gap: 2 },
  rowLabel: text.label,
  rowDate: text.small,
  rowAmount: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  plus: { color: colors.gain },
  minus: { color: colors.rivalText },
  empty: { ...text.bodySoft, marginTop: space.sm },
});
