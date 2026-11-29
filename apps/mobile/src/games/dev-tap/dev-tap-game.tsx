import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space, text } from '@/theme';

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
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xl,
    padding: space.xl,
  },
  time: {
    fontFamily: fonts.display,
    fontStyle: 'italic',
    fontSize: 48,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    paddingRight: 6,
  },
  button: {
    width: 264,
    height: 264,
    borderRadius: 132,
    backgroundColor: colors.you,
    borderWidth: 10,
    borderColor: colors.youTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.ink, transform: [{ scale: 0.96 }] },
  count: {
    fontFamily: fonts.display,
    fontStyle: 'italic',
    fontSize: 104,
    lineHeight: 108,
    color: colors.onDark,
    fontVariant: ['tabular-nums'],
    paddingRight: 8,
  },
  hint: { fontSize: 16, fontWeight: '600', color: colors.onDarkSoft },
  note: text.bodySoft,
});
