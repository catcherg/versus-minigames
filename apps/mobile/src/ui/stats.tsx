import { type ColorValue, StyleSheet, Text, View } from 'react-native';

import { colors, space } from '@/theme';

export type Stat = {
  label: string;
  value: string;
  /** Colour for the value, e.g. green for coins won. Ink by default. */
  tone?: ColorValue;
};

/** A row of two to four figures, each with its name under it. Goes inside a Card. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <View style={styles.strip}>
      {stats.map((stat) => (
        <View
          key={stat.label}
          style={styles.stat}
          accessible
          accessibilityLabel={`${stat.label}: ${stat.value}`}
        >
          <Text style={[styles.value, stat.tone ? { color: stat.tone } : null]} numberOfLines={1}>
            {stat.value}
          </Text>
          <Text style={styles.label} numberOfLines={1}>
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** What happens, in order. Only for a real sequence: the numbers carry the order. */
export function Steps({ steps }: { steps: string[] }) {
  return (
    <View style={styles.steps}>
      {steps.map((step, index) => (
        <View key={step} style={styles.step}>
          <View style={styles.number} accessible={false}>
            <Text style={styles.numberText}>{index + 1}</Text>
          </View>
          <Text style={styles.stepText} accessibilityLabel={`Step ${index + 1}: ${step}`}>
            {step}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', paddingVertical: space.lg },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  value: { fontSize: 22, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  label: { fontSize: 13, color: colors.inkSoft },
  steps: { gap: space.md, paddingVertical: space.lg },
  step: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  number: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.youTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: { fontSize: 14, fontWeight: '800', color: colors.youText },
  stepText: { flex: 1, fontSize: 16, lineHeight: 22, color: colors.ink, paddingTop: 2 },
});
