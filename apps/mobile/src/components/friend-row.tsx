import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { PublicProfile } from '@/api/types';
import { colors, space, type } from '@/theme';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';

/** One person in a list: name on the left, actions or a status label on the right. */
export function FriendRow({ profile, children }: { profile: PublicProfile; children?: ReactNode }) {
  return (
    <View style={styles.row} testID={`friend-row-${profile.username}`}>
      <Avatar name={profile.displayName} />
      <View style={styles.names}>
        <Text style={type.label} numberOfLines={1}>
          {profile.displayName}
        </Text>
        <Text style={type.small} numberOfLines={1}>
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
    <Button
      label={props.label}
      onPress={props.onPress}
      size="sm"
      variant={kind === 'primary' ? 'primary' : kind === 'danger' ? 'danger' : 'ghost'}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel}
      testID={props.testID}
    />
  );
}

export function RowStatus({ label }: { label: string }) {
  return <Text style={styles.status}>{label}</Text>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 68,
    paddingVertical: space.sm,
  },
  names: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  status: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
});
