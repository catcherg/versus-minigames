import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewProps } from 'react-native';

import { colors, radius, space, text, type } from '@/theme';

/** A white surface on the paper. Rows inside it are separated with `Divider`. */
export function Card({ style, ...rest }: ViewProps) {
  return <View style={[styles.card, style]} {...rest} />;
}

export function Divider() {
  return <View style={styles.divider} />;
}

/** Children with a hairline between each pair. */
export function Rows({ children }: { children: ReactNode[] }) {
  const items = children.filter((child) => child !== null && child !== false);
  return (
    <>
      {items.map((child, index) => (
        // The index is the key: the rows are static for a render and carry no state.
        <View key={index}>
          {index > 0 ? <Divider /> : null}
          {child}
        </View>
      ))}
    </>
  );
}

/** One fact: what it is on the left, its value on the right. */
export function FactRow(props: {
  label: string;
  value: string;
  strong?: boolean;
  testID?: string;
}) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${props.label}: ${props.value}`}>
      <Text style={type.bodySoft}>{props.label}</Text>
      <Text style={[styles.factValue, props.strong && styles.factStrong]} testID={props.testID}>
        {props.value}
      </Text>
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return (
    <Text style={styles.sectionTitle} accessibilityRole="header">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: space.lg,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
  },
  factValue: { fontSize: 16, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] },
  factStrong: { fontWeight: '800', color: colors.youText },
  sectionTitle: { ...text.heading, marginBottom: space.sm },
});
