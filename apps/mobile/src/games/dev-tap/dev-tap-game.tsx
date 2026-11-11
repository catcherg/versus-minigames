import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { GameRendererProps } from '../registry';

// dev_tap (ROADMAP §9.1): tap as many times as possible before the time runs out. The count
// shown is the server's, from its last answer, so a player sees exactly what will be scored.
export function DevTapGame({ score, endsAtMs, nowMs, act }: GameRendererProps) {
  const leftMs = Math.max(0, endsAtMs - nowMs());
  const seconds = (Math.ceil(leftMs / 100) / 10).toFixed(1);
  return (
    <View style={styles.container}>
      <Text
        style={styles.time}
        accessibilityLabel={`${seconds} seconds left`}
        testID="dev-tap-time"
      >
        {seconds} s
      </Text>
      <Pressable
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        onPressIn={() => act({ type: 'tap' })}
        accessibilityRole="button"
        accessibilityLabel="Tap"
        testID="dev-tap-button"
      >
        <Text style={styles.count} testID="dev-tap-count">
          {score}
        </Text>
        <Text style={styles.hint}>taps counted</Text>
      </Pressable>
      <Text style={styles.note}>Tap the circle as fast as you can.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, padding: 24 },
  time: { fontSize: 34, fontWeight: '700', fontVariant: ['tabular-nums'] },
  button: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
  count: { fontSize: 88, fontWeight: '700', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  hint: { fontSize: 16, color: '#FFFFFF', opacity: 0.9 },
  note: { fontSize: 15, opacity: 0.6 },
});
