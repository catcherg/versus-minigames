import { ECONOMY, GUARDRAIL, settleAmounts, stakeGuardrail } from '@versus/game-core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '@/api/api-error';
import { createChallenge } from '@/api/matches';
import { useSession } from '@/auth/session-provider';
import { StakePicker } from '@/components/stake-picker';
import { useFriends } from '@/hooks/use-friends';
import { useGames } from '@/hooks/use-games';
import { useMatches, useRefreshMatches } from '@/hooks/use-matches';
import { useRatings } from '@/hooks/use-ratings';
import { useWalletBalance } from '@/hooks/use-wallet';
import { HOW_A_MATCH_WORKS } from '@/lib/how-it-works';
import { headToHeadLine, matchRecord } from '@/lib/match-stats';
import { challengeErrorMessage, stakeRange } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';
import { colors, radius, space, text, type } from '@/theme';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { Card, Divider, FactRow, Rows, SectionTitle } from '@/ui/card';
import { Steps } from '@/ui/stats';

// Friend → game → stake on one screen. The stake step shows plain facts only: the range, the
// pot, the fee and what the winner receives. It never suggests an amount (ROADMAP §3.16).
export default function NewChallenge() {
  const router = useRouter();
  const params = useLocalSearchParams<{ friendId?: string }>();
  const auth = useSession();
  const myId = auth.status === 'signedIn' ? auth.session.user.id : null;

  const friends = useFriends();
  const games = useGames();
  const balance = useWalletBalance();
  const refreshMatches = useRefreshMatches();
  const allMatches = useMatches();

  const [pickedFriend, setPickedFriend] = useState<string | null>(params.friendId ?? null);
  const [pickedGame, setPickedGame] = useState<string | null>(null);
  const [pickedStake, setPickedStake] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const friendList = friends.data?.friends ?? [];
  const friend = friendList.find((f) => f.id === pickedFriend) ?? null;
  const gameList = games.data ?? [];
  // With a single game there is nothing to choose.
  const game =
    gameList.find((g) => g.id === pickedGame) ??
    (gameList.length === 1 ? gameList[0] : null) ??
    null;

  const ratings = useRatings(game?.id ?? null, myId && friend ? [myId, friend.id] : null);
  const guardrail =
    game && ratings.data
      ? stakeGuardrail({
          a: ratings.data[0],
          b: ratings.data[1],
          minStake: game.minStake,
          maxStake: game.maxStake,
        })
      : null;
  const range =
    game && guardrail && balance.data !== undefined
      ? stakeRange(game, guardrail.maxStake, balance.data)
      : null;
  // The picker starts at the minimum and only moves when the person moves it.
  const stake = range ? Math.min(Math.max(pickedStake ?? range.min, range.min), range.max) : null;

  async function send(confirmGuardrail: boolean) {
    if (!friend || !game || stake === null) return;
    setSending(true);
    setError(null);
    try {
      const { matchId } = await createChallenge({
        opponentId: friend.id,
        gameId: game.id,
        stake,
        ...(confirmGuardrail ? { confirmGuardrail: true } : {}),
      });
      await refreshMatches();
      router.replace(`/challenge/${matchId}`);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'internal';
      if (code === 'guardrail_confirmation_required' && !confirmGuardrail) {
        confirmLongShot();
      } else {
        setError(challengeErrorMessage(code));
      }
      setSending(false);
    }
  }

  // The warning for a rating gap of 300 or more (task 7.2 replaces the alert with its screen).
  function confirmLongShot() {
    const chance = guardrail ? Math.round(guardrail.underdogWinProbability * 100) : null;
    Alert.alert(
      'This is a long shot',
      chance === null
        ? 'Your ratings are far apart. Send anyway?'
        : `Your ratings are far apart: the lower-rated player wins about ${chance}% of the time. Send anyway?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send', onPress: () => void send(true) },
      ],
    );
  }

  function onSend() {
    if (guardrail?.needsConfirmation) confirmLongShot();
    else void send(false);
  }

  const loading = friends.isPending || games.isPending;
  const amounts = stake === null ? null : settleAmounts(stake);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
    >
      {loading ? <ActivityIndicator style={styles.loading} color={colors.youText} /> : null}

      {!loading && friendList.length === 0 ? (
        <View style={styles.block}>
          <Text style={styles.note} testID="challenge-no-friends">
            You can only challenge friends. Add one first.
          </Text>
          <Button
            label="Go to Friends"
            variant="secondary"
            onPress={() => router.replace('/friends')}
          />
        </View>
      ) : null}

      {!loading && friendList.length > 0 ? (
        <View style={styles.block}>
          <SectionTitle>Who</SectionTitle>
          <Card>
            {friend ? (
              <View style={styles.person}>
                <Avatar name={friend.displayName} tone="rival" />
                <View style={styles.personText}>
                  <Text style={type.label}>{friend.displayName}</Text>
                  <Text style={type.small}>@{friend.username}</Text>
                </View>
                <Button
                  label="Change"
                  variant="ghost"
                  size="sm"
                  onPress={() => {
                    setPickedFriend(null);
                    setPickedStake(null);
                    setError(null);
                  }}
                />
              </View>
            ) : (
              <Rows>
                {friendList.map((f) => (
                  <Pressable
                    key={f.id}
                    style={({ pressed }) => [styles.person, pressed && styles.pressed]}
                    onPress={() => setPickedFriend(f.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Challenge ${f.displayName}`}
                    testID={`challenge-friend-${f.username}`}
                  >
                    <Avatar name={f.displayName} />
                    <View style={styles.personText}>
                      <Text style={type.label}>{f.displayName}</Text>
                      <Text style={type.small}>@{f.username}</Text>
                      <Text style={styles.standing}>
                        {headToHeadLine(matchRecord(allMatches.data ?? [], f.id), f.displayName)}
                      </Text>
                    </View>
                    <Text style={styles.chevron} accessible={false}>
                      ›
                    </Text>
                  </Pressable>
                ))}
              </Rows>
            )}
          </Card>
        </View>
      ) : null}

      {!friend && !loading && friendList.length > 0 ? (
        <View style={styles.block}>
          <SectionTitle>How a match works</SectionTitle>
          <Card>
            <Steps steps={[...HOW_A_MATCH_WORKS]} />
          </Card>
        </View>
      ) : null}

      {friend && !loading ? (
        <View style={styles.block}>
          <SectionTitle>Game</SectionTitle>
          {gameList.length === 0 ? (
            <Text style={styles.note}>No game is available right now.</Text>
          ) : gameList.length === 1 && game ? (
            <View style={styles.chips}>
              <View style={[styles.chip, styles.chipOn]}>
                <Text style={[styles.chipText, styles.chipTextOn]} testID="challenge-game">
                  {game.name}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.chips}>
              {gameList.map((g) => (
                <Pressable
                  key={g.id}
                  style={[styles.chip, g.id === game?.id && styles.chipOn]}
                  onPress={() => {
                    setPickedGame(g.id);
                    setPickedStake(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: g.id === game?.id }}
                  testID={`challenge-game-${g.id}`}
                >
                  <Text style={[styles.chipText, g.id === game?.id && styles.chipTextOn]}>
                    {g.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {friend && game ? (
        <View style={styles.block}>
          <SectionTitle>Stake</SectionTitle>
          {ratings.isPending || balance.data === undefined ? (
            <ActivityIndicator color={colors.youText} />
          ) : ratings.isError ? (
            <Text style={styles.error}>Couldn&apos;t load ratings. Go back and try again.</Text>
          ) : range === null || stake === null || amounts === null ? (
            <Text style={styles.note} testID="challenge-no-coins">
              You need at least {game.minStake} coins to challenge. You have{' '}
              {formatCoins(balance.data)}.
            </Text>
          ) : (
            <>
              <Card style={styles.stakeCard}>
                <StakePicker
                  value={stake}
                  min={range.min}
                  max={range.max}
                  onChange={setPickedStake}
                />
              </Card>
              <Card testID="stake-facts">
                <FactRow label="Pot" value={`${formatCoins(amounts.pot)} coins`} />
                <Divider />
                <FactRow label="Fee (10%)" value={`${formatCoins(amounts.fee)} coins`} />
                <Divider />
                <FactRow
                  label="Winner receives"
                  value={`${formatCoins(amounts.winnerReceives)} coins`}
                  strong
                />
              </Card>
              <Text style={styles.note}>
                You both put in {formatCoins(stake)}. From {range.min} to {formatCoins(range.max)},
                in steps of {ECONOMY.STAKE_STEP}.
              </Text>
              {guardrail && guardrail.maxStake < game.maxStake ? (
                <Text style={styles.note} testID="stake-cap-reason">
                  {guardrail.gap >= GUARDRAIL.BLOCK_GAP
                    ? `Your ratings are ${guardrail.gap} points apart, so the stake is limited to ${game.minStake}.`
                    : `New players can stake up to ${GUARDRAIL.NEWCOMER_MAX_STAKE} until both of you have played ${GUARDRAIL.NEWCOMER_GAMES} rated games.`}
                </Text>
              ) : null}
              {error ? (
                <Text style={styles.error} accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
              <Button
                label="Send challenge"
                onPress={onSend}
                busy={sending}
                testID="challenge-send"
              />
              <Text style={styles.small}>
                Your {formatCoins(stake)} coins are locked when you send. You get them back if{' '}
                {friend.displayName} declines or doesn&apos;t answer in 24 hours.
              </Text>
            </>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.paper },
  container: { padding: space.xl, gap: space.xl },
  loading: { marginTop: space.xl },
  block: { gap: space.md },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 68,
    paddingVertical: space.sm,
  },
  personText: { flex: 1 },
  chevron: { fontSize: 26, color: colors.line },
  standing: { fontSize: 14, lineHeight: 19, color: colors.ink, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.you },
  chipText: { fontSize: 16, color: colors.ink, fontWeight: '700' },
  chipTextOn: { color: colors.onDark },
  stakeCard: { paddingVertical: space.lg },
  note: text.small,
  small: { ...text.small, textAlign: 'center' },
  error: text.error,
  pressed: { opacity: 0.6 },
});
