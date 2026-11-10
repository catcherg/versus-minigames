import { ScrollView, StyleSheet, Text } from 'react-native';

import { RulesSummary } from '@/components/rules-summary';

// Stub until task 2.6, which adds the full rules, their version and the worked fee example.
export default function Rules() {
  return (
    // "automatic" keeps the content clear of the translucent iOS header.
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      <Text style={styles.title} accessibilityRole="header">
        The short version
      </Text>
      <RulesSummary />
      <Text style={styles.note}>The full rules page is on its way.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 16 },
  title: { fontSize: 22, fontWeight: '700' },
  note: { fontSize: 15, opacity: 0.6 },
});
