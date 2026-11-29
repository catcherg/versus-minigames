import { RULES_VERSION } from '@versus/game-core';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { RULES_SECTIONS } from '@/lib/rules-content';
import { colors, space, text } from '@/theme';

/** The full rules (task 2.6). Onboarding records the version shown at the bottom. */
export default function Rules() {
  return (
    // "automatic" keeps the content clear of the translucent iOS header.
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
    >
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
  screen: { backgroundColor: colors.paper },
  container: { padding: space.xl, gap: space.xl },
  section: { gap: space.sm },
  title: { ...text.title, fontSize: 26, lineHeight: 30 },
  line: text.body,
  version: { ...text.small, marginTop: space.sm },
});
