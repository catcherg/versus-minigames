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
import { useRefreshMatches } from '@/hooks/use-matches';
import { useRatings } from '@/hooks/use-ratings';
import { useWalletBalance } from '@/hooks/use-wallet';
import { challengeErrorMessage, stakeRange } from '@/lib/match-view';
import { formatCoins } from '@/lib/wallet';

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
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      {loading ? <ActivityIndicator style={styles.loading} /> : null}

      {!loading && friendList.length === 0 ? (
        <View style={styles.block}>
          <Text style={styles.note} testID="challenge-no-friends">
            You can only challenge friends. Add one first.
          </Text>
          <LinkButton label="Go to Friends" onPress={() => router.replace('/friends')} />
        </View>
      ) : null}

      {!loading && friendList.length > 0 ? (
        <View style={styles.block}>
          <Text style={styles.heading} accessibilityRole="header">
            Who
          </Text>
          {friend ? (
            <View style={styles.chosen}>
              <View style={styles.chosenText}>
                <Text style={styles.name}>{friend.displayName}</Text>
                <Text style={styles.sub}>@{friend.username}</Text>
              </View>
              <LinkButton
                label="Change"
                onPress={() => {
                  setPickedFriend(null);
                  setPickedStake(null);
                  setError(null);
                }}
              />
            </View>
          ) : (
            friendList.map((f) => (
              <Pressable
                key={f.id}
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                onPress={() => setPickedFriend(f.id)}
                accessibilityRole="button"
                accessibilityLabel={`Challenge ${f.displayName}`}
                testID={`challenge-friend-${f.username}`}
              >
                <Text style={styles.name}>{f.displayName}</Text>
                <Text style={styles.sub}>@{f.username}</Text>
              </Pressable>
            ))
          )}
        </View>
      ) : null}

      {friend && !loading ? (
        <View style={styles.block}>
          <Text style={styles.heading} accessibilityRole="header">
            Game
          </Text>
          {gameList.length === 0 ? (
            <Text style={styles.note}>No game is available right now.</Text>
          ) : gameList.length === 1 && game ? (
            <Text style={styles.name} testID="challenge-game">
              {game.name}
            </Text>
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
          <Text style={styles.heading} accessibilityRole="header">
            Stake
          </Text>
          {ratings.isPending || balance.data === undefined ? (
            <ActivityIndicator />
          ) : ratings.isError ? (
            <Text style={styles.error}>Couldn&apos;t load ratings. Go back and try again.</Text>
          ) : range === null || stake === null || amounts === null ? (
            <Text style={styles.note} testID="challenge-no-coins">
              You need at least {game.minStake} coins to challenge. You have{' '}
              {formatCoins(balance.data)}.
            </Text>
          ) : (
            <>
              <StakePicker
                value={stake}
                min={range.min}
                max={range.max}
                onChange={setPickedStake}
              />
              <Text style={styles.facts} testID="stake-facts">
                Pot {formatCoins(amounts.pot)} · fee {formatCoins(amounts.fee)} · winner receives{' '}
                {formatCoins(amounts.winnerReceives)}
              </Text>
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
              <Pressable
                style={({ pressed }) => [styles.button, (pressed || sending) && styles.pressed]}
                onPress={onSend}
                disabled={sending}
                accessibilityRole="button"
                accessibilityState={{ disabled: sending, busy: sending }}
                testID="challenge-send"
              >
                {sending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Send challenge</Text>
                )}
              </Pressable>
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

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.link} onPress={onPress} accessibilityRole="button" hitSlop={8}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 24 },
  loading: { marginTop: 24 },
  block: { gap: 10 },
  heading: { fontSize: 13, fontWeight: '700', opacity: 0.6, textTransform: 'uppercase' },
  chosen: { flexDirection: 'row', alignItems: 'center' },
  chosenText: { flex: 1 },
  option: { minHeight: 52, justifyContent: 'center' },
  name: { fontSize: 17, fontWeight: '600' },
  sub: { fontSize: 14, opacity: 0.6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#208AEF',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: '#208AEF' },
  chipText: { fontSize: 15, color: '#208AEF', fontWeight: '600' },
  chipTextOn: { color: '#FFFFFF' },
  facts: { fontSize: 16, textAlign: 'center', fontVariant: ['tabular-nums'] },
  note: { fontSize: 15, opacity: 0.7, textAlign: 'center' },
  small: { fontSize: 13, opacity: 0.6, textAlign: 'center' },
  error: { color: '#C62828', fontSize: 15, textAlign: 'center' },
  button: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#208AEF',
    marginTop: 4,
  },
  pressed: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  linkText: { fontSize: 16, color: '#208AEF' },
});
