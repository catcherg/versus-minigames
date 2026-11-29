import { StyleSheet, Text, View } from 'react-native';

import { type } from '@/theme';
import { Coin } from '@/ui/coin';

/** The short version of the rules, shown in onboarding. The full page is `/rules`. */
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
          <View style={styles.bullet}>
            <Coin size={12} />
          </View>
          <Text style={[type.body, styles.text]}>{rule}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  bullet: { height: 23, justifyContent: 'center' },
  text: { flex: 1 },
});
