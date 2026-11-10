// DEMO SLICE (demo/mvp): balance, challenges, matches to play and recent results.
// Phase 3 (task 3.7) replaces this with the planned Home.
import { useQueryClient } from '@tanstack/react-query';
import { Link, router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { respondChallenge } from '@/api/matches';
import { RowButton, RowStatus } from '@/components/friend-row';
import { useFriends } from '@/hooks/use-friends';
import { BALANCE_KEY, MATCHES_KEY, useBalance, useMatches, useMyId } from '@/hooks/use-matches';
import { useMyProfile } from '@/hooks/use-my-profile';
import { outcomeFor, signed } from '@/lib/match-view';

export default function Home() {
  const profile = useMyProfile();
  const myId = useMyId();
  const balance = useBalance();
  const matches = useMatches();
  const queryClient = useQueryClient();
  const friends = useFriends().data?.friends ?? [];
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const all = matches.data ?? [];
  const incoming = all.filter((m) => m.match.status === 'pending' && m.match.opponent_id === myId);
  const sent = all.filter((m) => m.match.status === 'pending' && m.match.challenger_id === myId);
  const active = all.filter((m) => m.match.status === 'active');
  const recent = all.filter((m) => m.match.status === 'settled').slice(0, 5);
  const name = (m: (typeof all)[number]) => m.other?.displayName ?? 'A friend';

  async function respond(matchId: string, accept: boolean) {
    setBusyId(matchId);
    setError(null);
    try {
      await respondChallenge(matchId, accept);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: MATCHES_KEY }),
        queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
      ]);
      if (accept) router.push({ pathname: '/match/[id]', params: { id: matchId } });
    } catch {
      setError(
        accept ? "Couldn't accept. Do you have enough coins?" : "Couldn't decline. Try again.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title} testID="home-greeting">
        Hi, {profile.data?.displayName ?? 'there'}
      </Text>

      <View style={styles.wallet}>
        <Text style={styles.walletLabel}>Your coins</Text>
        <Text style={styles.walletValue} testID="balance">
          {balance.data == null ? '…' : balance.data.toLocaleString('en-US')}
        </Text>
        <Text style={styles.walletNote}>Virtual coins. No cash value.</Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Section title="Play a friend">
        {friends.length === 0 ? (
          <Text style={styles.empty}>Add a friend on the Friends tab to start a match.</Text>
        ) : (
          friends.map((person) => (
            <Row key={person.id} title={person.displayName} detail="Tap Race · 5 seconds">
              <RowButton
                label="Challenge"
                kind="primary"
                onPress={() =>
                  router.push({
                    pathname: '/challenge/[friendId]',
                    params: { friendId: person.id, name: person.displayName },
                  })
                }
                accessibilityLabel={`Challenge ${person.displayName}`}
                testID={`home-challenge-${person.username}`}
              />
            </Row>
          ))
        )}
      </Section>

      {incoming.length > 0 ? (
        <Section title="Challenges for you">
          {incoming.map((m) => (
            <Row key={m.match.id} title={name(m)} detail={`Tap Race · ${m.match.stake} coins`}>
              <RowButton
                label="Decline"
                disabled={busyId === m.match.id}
                onPress={() => void respond(m.match.id, false)}
                accessibilityLabel={`Decline challenge from ${name(m)}`}
              />
              <RowButton
                label="Accept"
                kind="primary"
                disabled={busyId === m.match.id}
                onPress={() => void respond(m.match.id, true)}
                accessibilityLabel={`Accept challenge from ${name(m)}`}
                testID="accept-challenge"
              />
            </Row>
          ))}
        </Section>
      ) : null}

      {active.length > 0 ? (
        <Section title="Ready to play">
          {active.map((m) => (
            <Row key={m.match.id} title={name(m)} detail={`Tap Race · ${m.match.stake} coins`}>
              <RowButton
                label="Play"
                kind="primary"
                onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.match.id } })}
                accessibilityLabel={`Play your match against ${name(m)}`}
                testID="play-match"
              />
            </Row>
          ))}
        </Section>
      ) : null}

      {sent.length > 0 ? (
        <Section title="Sent">
          {sent.map((m) => (
            <Row key={m.match.id} title={name(m)} detail={`Tap Race · ${m.match.stake} coins`}>
              <RowStatus label="Waiting" />
            </Row>
          ))}
        </Section>
      ) : null}

      {recent.length > 0 ? (
        <Section title="Recent results">
          {recent.map((m) => {
            const outcome = myId ? outcomeFor(m.match, myId) : null;
            if (!outcome) return null;
            return (
              <Row
                key={m.match.id}
                title={name(m)}
                detail={`${outcome.myScore} – ${outcome.theirScore} · ${outcome.kind}`}
              >
                <RowButton
                  label={signed(outcome.coinChange)}
                  onPress={() =>
                    router.push({ pathname: '/match/[id]/results', params: { id: m.match.id } })
                  }
                  accessibilityLabel={`Result against ${name(m)}: ${signed(outcome.coinChange)} coins`}
                />
              </Row>
            );
          })}
        </Section>
      ) : null}

      {__DEV__ ? (
        <Link href="/debug" style={styles.link}>
          Debug: game-core versions
        </Link>
      ) : null}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row(props: { title: string; detail: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {props.title}
        </Text>
        <Text style={styles.rowDetail} numberOfLines={1}>
          {props.detail}
        </Text>
      </View>
      <View style={styles.rowActions}>{props.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 16 },
  title: { fontSize: 28, fontWeight: '700' },
  wallet: { borderRadius: 16, backgroundColor: '#208AEF', padding: 20, gap: 2 },
  walletLabel: { fontSize: 15, color: '#FFFFFF', opacity: 0.85 },
  walletValue: { fontSize: 44, fontWeight: '800', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  walletNote: { fontSize: 13, color: '#FFFFFF', opacity: 0.85 },
  error: { color: '#C62828', fontSize: 15 },
  section: { gap: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', opacity: 0.6, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 17, fontWeight: '600' },
  rowDetail: { fontSize: 14, opacity: 0.6 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  empty: { fontSize: 16, opacity: 0.6 },
  link: { marginTop: 8, fontSize: 16, color: '#208AEF' },
});
