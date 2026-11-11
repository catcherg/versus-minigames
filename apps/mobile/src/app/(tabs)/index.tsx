import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { MatchView } from '@/api/types';
import { BalanceHeader } from '@/components/balance-header';
import { MatchRow } from '@/components/match-row';
import { clientGame } from '@/games/registry';
import { useMatches, useProfiles } from '@/hooks/use-matches';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useWalletBalance } from '@/hooks/use-wallet';
import { homeSections } from '@/lib/match-view';

const SECTIONS = [
  { key: 'incoming', title: 'Challenges for you' },
  { key: 'yourTurn', title: 'Your turn' },
  { key: 'waiting', title: 'Waiting on your opponent' },
  { key: 'recent', title: 'Recent' },
] as const;

export default function Home() {
  const router = useRouter();
  const profile = useMyProfile();
  const matches = useMatches();
  const balance = useWalletBalance();
  const [refreshing, setRefreshing] = useState(false);

  const views = matches.data ?? [];
  const profiles = useProfiles(views.map((v) => v.opponent.userId));
  const sections = homeSections(views);

  const refetchMatches = matches.refetch;
  const refetchBalance = balance.refetch;
  const reload = useCallback(
    () => Promise.all([refetchMatches(), refetchBalance()]),
    [refetchMatches, refetchBalance],
  );
  // Realtime keeps the lists fresh; this covers a dropped socket.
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

  function row(view: MatchView) {
    const opponent = profiles.data?.get(view.opponent.userId);
    return (
      <MatchRow
        key={view.id}
        view={view}
        opponentName={opponent?.displayName ?? 'Player'}
        opponentUsername={opponent?.username ?? 'them'}
        gameName={clientGame(view.gameId)?.name ?? view.gameId}
        // Every row opens the challenge screen for now. The match and results screens arrive
        // with the second half of task 3.7.
        onPress={() => router.push(`/challenge/${view.id}`)}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={styles.title} testID="home-greeting">
        Hi, {profile.data?.displayName ?? 'there'}
      </Text>
      <BalanceHeader />
      <Pressable
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        onPress={() => router.push('/challenge/new')}
        accessibilityRole="button"
        testID="new-challenge"
      >
        <Text style={styles.buttonText}>New challenge</Text>
      </Pressable>

      {matches.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {matches.isError ? (
        <Text style={styles.error} accessibilityRole="alert">
          Couldn&apos;t load your matches. Pull down to try again.
        </Text>
      ) : null}
      {matches.isSuccess && views.length === 0 ? (
        <Text style={styles.empty} testID="home-empty">
          No matches yet. Challenge a friend.
        </Text>
      ) : null}

      {SECTIONS.map(({ key, title }) =>
        sections[key].length > 0 ? (
          <View key={key} style={styles.section} testID={`home-section-${key}`}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              {title}
            </Text>
            {sections[key].map(row)}
          </View>
        ) : null,
      )}

      {__DEV__ ? (
        <Link href="/debug" style={styles.link}>
          Debug: game-core versions
        </Link>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 8 },
  title: { fontSize: 28, fontWeight: '700', textAlign: 'center' },
  button: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#208AEF',
    marginTop: 8,
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  loading: { marginTop: 24 },
  empty: { fontSize: 16, opacity: 0.6, textAlign: 'center', marginTop: 24 },
  error: { color: '#C62828', fontSize: 15, textAlign: 'center', marginTop: 16 },
  section: { marginTop: 20 },
  sectionTitle: { fontSize: 13, fontWeight: '700', opacity: 0.6, textTransform: 'uppercase' },
  link: { marginTop: 24, fontSize: 16, color: '#208AEF', textAlign: 'center' },
});
