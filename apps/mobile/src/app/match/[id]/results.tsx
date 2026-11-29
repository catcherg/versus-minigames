import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { MatchView } from '@/api/types';
import { clientGame } from '@/games/registry';
import { useMatch, useProfiles } from '@/hooks/use-matches';
import { matchRoute, outcomeFor } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';
import { colors, fonts, layout, space, text, type } from '@/theme';
import { BoutCard } from '@/ui/bout-card';
import { Button } from '@/ui/button';
import { Card, FactRow, Rows } from '@/ui/card';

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
        <ActivityIndicator accessibilityLabel="Loading" color={colors.you} />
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
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View>
        <Text style={type.bodySoft}>
          {clientGame(view.gameId)?.name ?? view.gameId} vs {otherName}
        </Text>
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
              view.result ? (
                <FactRow
                  key="pot"
                  label="Pot and fee"
                  value={`${formatCoins(view.result.pot)} pot, ${formatCoins(view.result.fee)} fee`}
                />
              ) : null,
              view.me.ratingBefore !== null && view.me.ratingAfter !== null ? (
                <FactRow
                  key="rating"
                  label="Rating"
                  value={`${view.me.ratingBefore} to ${view.me.ratingAfter}`}
                  testID="results-rating"
                />
              ) : null,
            ]}
          </Rows>
        </Card>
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
    fontStyle: 'italic',
    fontSize: 64,
    lineHeight: 76,
    marginTop: 4,
    color: colors.ink,
    paddingRight: 8,
  },
  won: { color: colors.you },
  lost: { color: colors.rivalText },
  note: text.bodySoft,
});
