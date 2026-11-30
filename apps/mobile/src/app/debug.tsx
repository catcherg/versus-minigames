import * as Sentry from '@sentry/react-native';
import { GAME_CORE_VERSION } from '@versus/game-core';
import { Redirect, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { fetchHealth, type Health } from '@/api/health';
import { isSentryEnabled, sentryEnvironment } from '@/lib/sentry';
import { colors } from '@/theme';

type HealthState =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ok'; health: Health };

/** Dev builds only: other builds that open this route (e.g. by deep link) go home. */
export default function DebugRoute() {
  return __DEV__ ? <DebugScreen /> : <Redirect href="/" />;
}

/**
 * Task 0.3: proves the app and the `api` Edge Function run the same game-core build.
 * Task 0.7: sends a test error to Sentry.
 */
function DebugScreen() {
  const [state, setState] = useState<HealthState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchHealth().then(
      (health) => {
        if (!cancelled) setState({ kind: 'ok', health });
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({ kind: 'error', message: error instanceof Error ? error.message : 'unknown' });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setState({ kind: 'loading' });
    setAttempt((n) => n + 1);
  };

  return (
    // `automatic` insets the content below the translucent iOS native-stack header.
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      <Stack.Screen options={{ headerTitle: 'Debug' }} />

      <Row label="game-core (bundled in app)" value={GAME_CORE_VERSION} />

      {state.kind === 'loading' ? (
        <View style={styles.status}>
          <ActivityIndicator />
          <Text style={styles.muted}>Calling GET /health…</Text>
        </View>
      ) : null}

      {state.kind === 'ok' ? (
        <>
          <Row label="game-core (server)" value={state.health.gameCore} />
          <Row label="api" value={state.health.api} />
          <Text style={styles.verdict} accessibilityRole="summary">
            {state.health.gameCore === GAME_CORE_VERSION
              ? '✅ versions match'
              : '❌ versions differ'}
          </Text>
        </>
      ) : null}

      {state.kind === 'error' ? (
        <>
          <Text style={styles.verdict}>❌ server unreachable</Text>
          <Text style={styles.error}>{state.message}</Text>
          <Text style={styles.muted}>
            Is the local API running? From the repo root (Docker/OrbStack on): pnpm dev:api
          </Text>
        </>
      ) : null}

      <Text style={styles.muted}>API: {process.env.EXPO_PUBLIC_API_URL ?? '(not set)'}</Text>

      <Pressable
        accessibilityRole="button"
        onPress={retry}
        disabled={state.kind === 'loading'}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>Check again</Text>
      </Pressable>

      <SentryCheck />
    </ScrollView>
  );
}

function SentryCheck() {
  const [result, setResult] = useState<string | null>(null);
  const enabled = isSentryEnabled();

  const sendTestError = () => {
    const eventId = Sentry.captureException(new Error('versus sentry test'));
    setResult(
      enabled
        ? `Sent test error (event ${eventId})`
        : 'Not sent: Sentry is off (set EXPO_PUBLIC_SENTRY_DSN in apps/mobile/.env.local)',
    );
  };

  return (
    <>
      <Row label="Sentry" value={enabled ? `on (${sentryEnvironment()})` : 'off (no DSN)'} />
      <Pressable
        accessibilityRole="button"
        onPress={sendTestError}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>Send test error</Text>
      </Pressable>
      {result ? <Text style={styles.muted}>{result}</Text> : null}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 16, color: colors.ink },
  value: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'], color: colors.ink },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  verdict: { fontSize: 18, fontWeight: '700', color: colors.ink },
  error: { fontSize: 14, color: colors.rivalText },
  muted: { fontSize: 13, color: colors.inkSoft },
  button: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.you,
  },
  buttonPressed: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
