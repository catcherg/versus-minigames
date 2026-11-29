import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { MatchView } from '@/api/types';
import { BalanceHeader } from '@/components/balance-header';
import { MatchRow } from '@/components/match-row';
import { clientGame } from '@/games/registry';
import { useMatches, useProfiles } from '@/hooks/use-matches';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useWalletBalance } from '@/hooks/use-wallet';
import { HOW_A_MATCH_WORKS } from '@/lib/how-it-works';
import { matchRecord } from '@/lib/match-stats';
import { homeSections, matchRoute } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';
import { colors, space, text, type } from '@/theme';
import { Button } from '@/ui/button';
import { Card, Rows, SectionTitle } from '@/ui/card';
import { SkeletonRows } from '@/ui/skeleton';
import { StatStrip, Steps } from '@/ui/stats';

const SECTIONS = [
  { key: 'incoming', title: 'Challenges for you', action: 'Answer' },
  { key: 'yourTurn', title: 'Your turn', action: 'Play' },
  { key: 'waiting', title: 'Waiting on your opponent', action: undefined },
  { key: 'recent', title: 'Recent', action: undefined },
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
  const record = matchRecord(views);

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

  function row(view: MatchView, action: string | undefined) {
    const opponent = profiles.data?.get(view.opponent.userId);
    return (
      <MatchRow
        key={view.id}
        view={view}
        opponentName={opponent?.displayName ?? 'Player'}
        opponentUsername={opponent?.username ?? 'them'}
        gameName={clientGame(view.gameId)?.name ?? view.gameId}
        action={action}
        onPress={() => router.push(matchRoute(view))}
      />
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.youText} />
      }
    >
      <Text style={type.title} numberOfLines={1} testID="home-greeting">
        Hi, {profile.data?.displayName ?? 'there'}
      </Text>
      <BalanceHeader />
      <Button
        label="New challenge"
        onPress={() => router.push('/challenge/new')}
        testID="new-challenge"
      />

      {matches.isPending ? (
        <Card style={styles.loading}>
          <SkeletonRows />
        </Card>
      ) : null}
      {matches.isError ? (
        <Text style={styles.error} accessibilityRole="alert">
          Couldn&apos;t load your matches. Pull down to try again.
        </Text>
      ) : null}
      {matches.isSuccess && views.length === 0 ? (
        <View style={styles.section}>
          <SectionTitle>How a match works</SectionTitle>
          <Card testID="home-empty">
            <Steps steps={[...HOW_A_MATCH_WORKS]} />
          </Card>
        </View>
      ) : null}

      {record.played > 0 ? (
        <View style={styles.section} testID="home-record">
          <SectionTitle>Your record</SectionTitle>
          <Card>
            <StatStrip
              stats={[
                { label: 'Played', value: String(record.played) },
                { label: 'Won', value: String(record.won) },
                { label: 'Lost', value: String(record.lost) },
                {
                  label: 'Coins',
                  value: formatCoins(record.coins, { signed: true }),
                  tone:
                    record.coins > 0
                      ? colors.gain
                      : record.coins < 0
                        ? colors.rivalText
                        : undefined,
                },
              ]}
            />
          </Card>
          {record.streak >= 2 ? (
            <Text style={styles.streak}>{record.streak} wins in a row.</Text>
          ) : null}
        </View>
      ) : null}

      {SECTIONS.map(({ key, title, action }) =>
        sections[key].length > 0 ? (
          <View key={key} style={styles.section} testID={`home-section-${key}`}>
            <SectionTitle>{title}</SectionTitle>
            <Card>
              <Rows>{sections[key].map((view) => row(view, action))}</Rows>
            </Card>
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
  screen: { backgroundColor: colors.paper },
  container: { padding: space.xl, gap: space.lg },
  loading: { marginTop: space.sm },
  streak: { ...text.small, marginTop: space.sm },
  error: { ...text.error, textAlign: 'center' },
  section: { marginTop: space.sm },
  link: { ...text.link, marginTop: space.lg, textAlign: 'center' },
});
