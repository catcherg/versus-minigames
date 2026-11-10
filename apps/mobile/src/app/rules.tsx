import { RULES_VERSION } from '@versus/game-core';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { RULES_SECTIONS } from '@/lib/rules-content';

/** The full rules (task 2.6). Onboarding records the version shown at the bottom. */
export default function Rules() {
  return (
    // "automatic" keeps the content clear of the translucent iOS header.
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      {RULES_SECTIONS.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">
            {section.title}
          </Text>
          {section.body.map((line) => (
            <Text key={line} style={styles.line}>
              {line}
            </Text>
          ))}
        </View>
      ))}
      <Text style={styles.version} testID="rules-version">
        Rules version {RULES_VERSION}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 24 },
  section: { gap: 8 },
  title: { fontSize: 20, fontWeight: '700' },
  line: { fontSize: 16, lineHeight: 23 },
  version: { fontSize: 14, opacity: 0.6, textAlign: 'center', marginTop: 8 },
});
