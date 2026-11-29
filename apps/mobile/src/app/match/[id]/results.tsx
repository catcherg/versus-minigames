import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { MatchView } from '@/api/types';
import { clientGame } from '@/games/registry';
import { useMatch, useMatches, useProfiles } from '@/hooks/use-matches';
import { headToHeadLine, matchRecord } from '@/lib/match-stats';
import { matchRoute, outcomeFor } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';
import { colors, fonts, layout, space, text, type } from '@/theme';
import { BoutCard } from '@/ui/bout-card';
import { Button } from '@/ui/button';
import { Card, FactRow, Rows, SectionTitle } from '@/ui/card';
import { StatStrip } from '@/ui/stats';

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
  const allMatches = useMatches();

  // Realtime brings the result in when the other player finishes; this covers a dropped socket.
  const { refetch } = match;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  if (id === null || match.isError) {
    return (
      <View style={layout.center}>
        <Text style={styles.note} testID="results-missing">
          This match isn&apos;t there any more.
        </Text>
      </View>
    );
  }
  if (!view) {
    return (
      <View style={layout.center}>
        <ActivityIndicator accessibilityLabel="Loading" color={colors.youText} />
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
  const versus = matchRecord(allMatches.data ?? [], view.opponent.userId);
  const ratingChange = outcome?.ratingChange ?? null;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View>
        <Text
          style={[
            styles.title,
            view.status === 'settled' && outcome?.kind === 'won' && styles.won,
            view.status === 'settled' && outcome?.kind === 'lost' && styles.lost,
          ]}
          testID="results-title"
        >
          {title}
        </Text>
        <Text style={type.bodySoft}>
          {clientGame(view.gameId)?.name ?? view.gameId} against {otherName}
        </Text>
        {detail ? <Text style={styles.note}>{detail}</Text> : null}
      </View>

      {/* A match won by forfeit before anyone played has no scores to show. */}
      {view.status === 'settled' && (view.me.score !== null || view.opponent.score !== null) ? (
        <BoutCard
          me={{ name: 'You', value: view.me.score === null ? '—' : String(view.me.score) }}
          them={{
            name: otherName,
            value: view.opponent.score === null ? '—' : String(view.opponent.score),
          }}
          reveal
          dim={outcome?.kind === 'won' ? 'them' : outcome?.kind === 'lost' ? 'me' : null}
          accessibilityLabel={`You ${view.me.score ?? 'no score'}, ${otherName} ${view.opponent.score ?? 'no score'}`}
        />
      ) : null}

      {outcome && view.status === 'settled' ? (
        <Card>
          <Rows>
            {[
              <FactRow
                key="coins"
                strong
                label="Coins"
                value={
                  outcome.coinChange === 0
                    ? 'No change'
                    : `${formatCoins(outcome.coinChange, { signed: true })} coins`
                }
                testID="results-coins"
              />,
              <FactRow key="stake" label="Your stake" value={`${formatCoins(view.stake)} coins`} />,
              view.result ? (
                <FactRow key="pot" label="Pot" value={`${formatCoins(view.result.pot)} coins`} />
              ) : null,
              view.result && view.result.fee > 0 ? (
                <FactRow key="fee" label="Fee" value={`${formatCoins(view.result.fee)} coins`} />
              ) : null,
              view.me.ratingBefore !== null && view.me.ratingAfter !== null ? (
                <FactRow
                  key="rating"
                  label="Rating"
                  value={`${view.me.ratingBefore} to ${view.me.ratingAfter}${
                    ratingChange === null || ratingChange === 0
                      ? ''
                      : ` (${ratingChange > 0 ? '+' : '−'}${Math.abs(ratingChange)})`
                  }`}
                  testID="results-rating"
                />
              ) : null,
            ]}
          </Rows>
        </Card>
      ) : null}
      {versus.played > 0 ? (
        <View testID="results-head-to-head">
          <SectionTitle>{headToHeadLine(versus, otherName)}</SectionTitle>
          <Card>
            <StatStrip
              stats={[
                { label: 'You won', value: String(versus.won) },
                { label: `${otherName} won`, value: String(versus.lost) },
                { label: 'Draws', value: String(versus.drawn) },
              ]}
            />
          </Card>
        </View>
      ) : null}

      {played ? (
        <Button
          label="Rematch"
          // Only the friend is carried over. The game and stake are picked again from scratch.
          onPress={() =>
            router.replace({
              pathname: '/challenge/new',
              params: { friendId: view.opponent.userId },
            })
          }
          testID="results-rematch"
        />
      ) : null}
      <Button
        label="Done"
        variant={played ? 'ghost' : 'secondary'}
        onPress={() => router.dismissTo('/')}
        testID="results-done"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.paper },
  container: { padding: space.xl, gap: space.lg },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 64,
    color: colors.ink,
    paddingRight: 8,
  },
  won: { color: colors.youText },
  lost: { color: colors.rivalText },
  note: text.bodySoft,
});
