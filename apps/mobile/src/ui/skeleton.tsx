import { StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/theme';

/** Placeholder rows shown while a list loads, in the shape of the rows that will replace them. */
export function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.row}>
          <View style={styles.disc} />
          <View style={styles.lines}>
            <View style={[styles.line, styles.short]} />
            <View style={styles.line} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 76 },
  disc: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.line },
  lines: { flex: 1, gap: space.sm },
  line: { height: 12, width: '70%', borderRadius: radius.pill, backgroundColor: colors.line },
  short: { width: '40%' },
});
