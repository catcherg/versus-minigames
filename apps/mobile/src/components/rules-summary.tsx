import { StyleSheet, Text, View } from 'react-native';

/** The short version of the rules. The full, versioned rules page arrives with task 2.6. */
export const RULES_SUMMARY = [
  "Coins are virtual. They have no cash value and can't be bought, sold or cashed out.",
  'Both players stake the same amount before a match starts.',
  'The winner gets the pot minus a 10% fee. A draw refunds both stakes in full.',
] as const;

export function RulesSummary() {
  return (
    <View style={styles.list}>
      {RULES_SUMMARY.map((rule) => (
        <View key={rule} style={styles.row}>
          <Text style={styles.bullet}>•</Text>
          <Text style={styles.text}>{rule}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { flexDirection: 'row', gap: 8 },
  bullet: { fontSize: 16, lineHeight: 22 },
  text: { flex: 1, fontSize: 16, lineHeight: 22 },
});
