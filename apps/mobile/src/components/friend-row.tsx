import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { PublicProfile } from '@/api/types';

/** One person in a list: name on the left, actions or a status label on the right. */
export function FriendRow({ profile, children }: { profile: PublicProfile; children?: ReactNode }) {
  return (
    <View style={styles.row} testID={`friend-row-${profile.username}`}>
      <View style={styles.names}>
        <Text style={styles.displayName} numberOfLines={1}>
          {profile.displayName}
        </Text>
        <Text style={styles.username} numberOfLines={1}>
          @{profile.username}
        </Text>
      </View>
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

export function RowButton(props: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  disabled?: boolean;
  /** Read by screen readers, e.g. "Accept request from Ada". */
  accessibilityLabel: string;
  testID?: string;
}) {
  const kind = props.kind ?? 'plain';
  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && styles.primary,
        (pressed || props.disabled) && styles.dimmed,
      ]}
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={{ disabled: props.disabled ?? false }}
      hitSlop={6}
      testID={props.testID}
    >
      <Text
        style={[
          styles.buttonText,
          kind === 'primary' && styles.primaryText,
          kind === 'danger' && styles.dangerText,
        ]}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

export function RowStatus({ label }: { label: string }) {
  return <Text style={styles.status}>{label}</Text>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6 },
  names: { flex: 1 },
  displayName: { fontSize: 17, fontWeight: '600' },
  username: { fontSize: 14, opacity: 0.6 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  button: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: '#208AEF' },
  dimmed: { opacity: 0.5 },
  buttonText: { fontSize: 15, fontWeight: '600', color: '#208AEF' },
  primaryText: { color: '#FFFFFF' },
  dangerText: { color: '#C62828' },
  status: { fontSize: 15, opacity: 0.6 },
});
