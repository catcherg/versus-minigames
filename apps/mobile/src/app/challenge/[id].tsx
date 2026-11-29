import { settleAmounts, stakeGuardrail } from '@versus/game-core';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/api-error';
import { cancelChallenge, respondChallenge } from '@/api/matches';
import { clientGame } from '@/games/registry';
import { useGames } from '@/hooks/use-games';
import { useMatches, useMatchView, useProfiles, useRefreshMatches } from '@/hooks/use-matches';
import { useRatings } from '@/hooks/use-ratings';
import { formatDeadline } from '@/lib/format-time';
import { headToHeadLine, matchRecord } from '@/lib/match-stats';
import { challengeErrorMessage, matchRoute, statusLine } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';
import { colors, layout, space, text, type } from '@/theme';
import { BoutCard } from '@/ui/bout-card';
import { Button as UiButton } from '@/ui/button';
import { Card, Divider, FactRow, SectionTitle } from '@/ui/card';
import { Steps } from '@/ui/stats';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One challenge: answer it, cancel it, or see where it stands.
export default function ChallengeDetail() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' && UUID.test(params.id) ? params.id : null;

  const match = useMatchView(id);
  const view = match.data;
  const profiles = useProfiles(view ? [view.opponent.userId] : []);
  const games = useGames();
  const refreshMatches = useRefreshMatches();
  const allMatches = useMatches();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const iAmOpponent = view ? view.me.userId === view.opponentId : false;
  const pending = view?.status === 'pending';
  // Only needed to warn before accepting a long shot. [challenger, me].
  const ratings = useRatings(
    view && pending && iAmOpponent ? view.gameId : null,
    view && pending && iAmOpponent ? [view.challengerId, view.me.userId] : null,
  );

  if (id === null || match.isError) {
    return (
      <View style={layout.center}>
        <Text style={styles.note} testID="challenge-missing">
          This challenge isn&apos;t there any more.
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

  // Accepted, or over: the match screen or the results screen has it from here.
  if (!pending) return <Redirect href={matchRoute(view)} />;

  const other = profiles.data?.get(view.opponent.userId);
  const otherName = other?.displayName ?? 'Player';
  const otherUsername = other?.username ?? 'them';
  const gameName = clientGame(view.gameId)?.name ?? view.gameId;
  const amounts = settleAmounts(view.stake);
  const versus = matchRecord(allMatches.data ?? [], view.opponent.userId);
  const gameRow = games.data?.find((g) => g.id === view.gameId);
  const guardrail =
    ratings.data && gameRow
      ? stakeGuardrail({
          a: ratings.data[0],
          b: ratings.data[1],
          minStake: gameRow.minStake,
          maxStake: gameRow.maxStake,
        })
      : null;

  async function run(action: () => Promise<unknown>, retryWithConfirm?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'internal';
      if (code === 'guardrail_confirmation_required' && retryWithConfirm) retryWithConfirm();
      else setError(challengeErrorMessage(code));
    } finally {
      // Refetch even after a failure: the challenge may have changed under us.
      await refreshMatches();
      setBusy(false);
    }
  }

  const accept = (confirmGuardrail: boolean) =>
    run(
      () =>
        respondChallenge(view.id, {
          accept: true,
          ...(confirmGuardrail ? { confirmGuardrail } : {}),
        }),
      confirmGuardrail ? undefined : confirmLongShot,
    );

  function confirmLongShot() {
    const chance = guardrail ? Math.round(guardrail.underdogWinProbability * 100) : null;
    Alert.alert(
      'This is a long shot',
      chance === null
        ? 'Your ratings are far apart. Accept anyway?'
        : `Your ratings are far apart: the lower-rated player wins about ${chance}% of the time. Accept anyway?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Accept', onPress: () => void accept(true) },
      ],
    );
  }

  function onAccept() {
    if (guardrail?.needsConfirmation) confirmLongShot();
    else void accept(false);
  }

  function onCancel() {
    Alert.alert('Cancel this challenge?', `Your ${view?.stake} coins come back to you.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel challenge',
        style: 'destructive',
        onPress: () =>
          void run(async () => {
            await cancelChallenge(view?.id ?? '');
            router.back();
          }),
      },
    ]);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
    >
      <BoutCard
        me={{ name: 'You' }}
        them={{ name: otherName }}
        accessibilityLabel={`You against ${otherName}`}
      />
      <View>
        <Text style={type.title} testID="challenge-title">
          {pending && iAmOpponent ? `${otherName} challenges you` : `You challenged ${otherName}`}
        </Text>
        <Text style={type.bodySoft}>
          @{otherUsername}
          {versus.played > 0 ? `. ${headToHeadLine(versus, otherName)}.` : ''}
        </Text>
      </View>

      <Card>
        <FactRow label="Game" value={gameName} />
        <Divider />
        <FactRow label="Stake" value={`${formatCoins(view.stake)} coins each`} />
        <Divider />
        <FactRow label="Pot" value={`${formatCoins(amounts.pot)} coins`} />
        <Divider />
        <FactRow
          label="Winner receives"
          value={`${formatCoins(amounts.winnerReceives)} coins`}
          strong
        />
        <Divider />
        <FactRow label="Answer by" value={formatDeadline(view.respondBy)} />
      </Card>

      {/* An incoming challenge already says who is asking and by when, above. */}
      {pending && iAmOpponent ? null : (
        <Text style={styles.status} testID="challenge-status">
          {statusLine(view, otherUsername, formatDeadline)}
        </Text>
      )}

      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {pending && iAmOpponent ? (
        <>
          <Text style={styles.note}>
            Accepting locks {formatCoins(view.stake)} of your coins. The winner receives the pot
            minus the 10% fee.
          </Text>
          <Button label="Accept" onPress={onAccept} busy={busy} testID="challenge-accept" primary />
          <Button
            label="Decline"
            onPress={() => void run(() => respondChallenge(view.id, { accept: false }))}
            busy={busy}
            testID="challenge-decline"
          />
        </>
      ) : null}

      {pending && !iAmOpponent ? (
        <>
          <Text style={styles.note}>
            Your {formatCoins(view.stake)} coins are locked until {otherName} answers.
          </Text>
          <Button
            label="Cancel challenge"
            onPress={onCancel}
            busy={busy}
            testID="challenge-cancel"
            danger
          />
        </>
      ) : null}

      <View style={styles.next}>
        <SectionTitle>What happens next</SectionTitle>
        <Card>
          <Steps
            steps={
              iAmOpponent
                ? [
                    `Accept, and ${formatCoins(view.stake)} of your coins are locked with ${otherName}'s.`,
                    'You each play the same round, any time in the next 24 hours.',
                    `The higher score receives ${formatCoins(amounts.winnerReceives)} coins. A draw returns both stakes.`,
                  ]
                : [
                    `${otherName} has 24 hours to answer. If they decline or don't, your coins come back.`,
                    'Once they accept, you each play the same round within 24 hours.',
                    `The higher score receives ${formatCoins(amounts.winnerReceives)} coins. A draw returns both stakes.`,
                  ]
            }
          />
        </Card>
      </View>
    </ScrollView>
  );
}

function Button(props: {
  label: string;
  onPress: () => void;
  busy: boolean;
  testID: string;
  primary?: boolean;
  danger?: boolean;
}) {
  return (
    <UiButton
      label={props.label}
      onPress={props.onPress}
      variant={props.primary ? 'primary' : props.danger ? 'danger' : 'secondary'}
      disabled={props.busy}
      testID={props.testID}
    />
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.paper },
  container: { padding: space.xl, gap: space.lg },
  status: text.heading,
  next: { marginTop: space.sm },
  note: text.bodySoft,
  error: text.error,
});
