// DEMO SLICE (demo/mvp): the Tap Race play screen. The phone sends taps; the server counts them.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { sendTap, startMatch } from '@/api/matches';
import { authStyles as form } from '@/auth/auth-styles';

type Phase = 'ready' | 'starting' | 'playing' | 'closing';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function PlayMatch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [phase, setPhase] = useState<Phase>('ready');
  const [error, setError] = useState<string | null>(null);
  const [msLeft, setMsLeft] = useState(0);
  const [localTaps, setLocalTaps] = useState(0);
  const [serverScore, setServerScore] = useState(0);
  // Taps are sent one after another so they reach the server in order.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const endsAt = useRef(0);

  const showResults = (score: number) =>
    router.replace({ pathname: '/match/[id]/results', params: { id, score: String(score) } });

  async function start() {
    setPhase('starting');
    setError(null);
    try {
      const round = await startMatch(id);
      if (round.finished) return showResults(0);
      // Time left on the server's clock, applied to this phone's clock.
      endsAt.current = Date.now() + round.roundLimitMs - (round.serverNowMs - round.startedAtMs);
      setMsLeft(endsAt.current - Date.now());
      setPhase('playing');
    } catch {
      setError("Couldn't start the round. Check the connection and try again.");
      setPhase('ready');
    }
  }

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setInterval(() => {
      const left = endsAt.current - Date.now();
      setMsLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(timer);
        setPhase('closing');
      }
    }, 50);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'closing') return;
    let cancelled = false;
    // After the window, an action no longer counts: it closes the round on the server.
    void queue.current.then(async () => {
      let score = 0;
      for (let attempt = 0; attempt < 10 && !cancelled; attempt++) {
        try {
          const res = await sendTap(id);
          score = res.score;
          if (res.finished) break;
        } catch {
          // Try again below.
        }
        await sleep(300);
      }
      if (!cancelled) showResults(score);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, id]);

  function tap() {
    if (phase !== 'playing') return;
    setLocalTaps((n) => n + 1);
    queue.current = queue.current
      .then(() => sendTap(id))
      .then((res) => setServerScore(res.score))
      .catch(() => undefined);
  }

  if (phase === 'ready' || phase === 'starting') {
    return (
      <View style={styles.center}>
        <Text style={form.title}>Tap Race</Text>
        <Text style={styles.body}>
          Tap the big button as many times as you can in 5 seconds. The clock starts when you press
          Start, and the server counts your taps.
        </Text>
        {error ? <Text style={form.error}>{error}</Text> : null}
        <Pressable
          style={[form.button, styles.wide, phase === 'starting' && form.buttonDisabled]}
          onPress={() => void start()}
          disabled={phase === 'starting'}
          accessibilityRole="button"
          testID="start-round"
        >
          <Text style={form.buttonText}>{phase === 'starting' ? 'Starting…' : 'Start'}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.center}>
      <Text style={styles.clock} testID="clock">
        {phase === 'closing' ? 'Time!' : `${(msLeft / 1000).toFixed(1)} s`}
      </Text>
      <Pressable
        style={({ pressed }) => [styles.target, pressed && styles.targetPressed]}
        onPressIn={tap}
        disabled={phase !== 'playing'}
        accessibilityRole="button"
        accessibilityLabel="Tap"
        testID="tap-target"
      >
        <Text style={styles.count}>{localTaps}</Text>
        <Text style={styles.targetHint}>TAP</Text>
      </Pressable>
      <Text style={styles.body} testID="server-score">
        Counted by the server: {serverScore}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 20 },
  body: { fontSize: 16, opacity: 0.7, textAlign: 'center' },
  wide: { alignSelf: 'stretch' },
  clock: { fontSize: 40, fontWeight: '700', fontVariant: ['tabular-nums'] },
  target: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetPressed: { backgroundColor: '#1565C0', transform: [{ scale: 0.97 }] },
  count: { fontSize: 72, fontWeight: '800', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  targetHint: { fontSize: 18, fontWeight: '700', color: '#FFFFFF', opacity: 0.8 },
});
