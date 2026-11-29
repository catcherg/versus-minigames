import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { PublicProfile } from '@/api/types';
import { colors, space, type } from '@/theme';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';

/** One person in a list: name on the left, actions or a status label on the right. */
export function FriendRow({
  profile,
  note,
  stacked,
  children,
}: {
  profile: PublicProfile;
  /** A third line under the username, e.g. where the two of you stand. */
  note?: string;
  /** Put the actions on their own line under the name, so a long note is never cut short. */
  stacked?: boolean;
  children?: ReactNode;
}) {
  const who = (
    <>
      <Avatar name={profile.displayName} />
      <View style={styles.names}>
        <Text style={type.label} numberOfLines={1}>
          {profile.displayName}
        </Text>
        <Text style={type.small} numberOfLines={1}>
          @{profile.username}
        </Text>
        {note ? (
          <Text style={styles.note} numberOfLines={1}>
            {note}
          </Text>
        ) : null}
      </View>
    </>
  );
  if (stacked) {
    return (
      <View style={styles.stack} testID={`friend-row-${profile.username}`}>
        <View style={styles.who}>{who}</View>
        <View style={styles.stackActions}>{children}</View>
      </View>
    );
  }
  return (
    <View style={styles.row} testID={`friend-row-${profile.username}`}>
      {who}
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
  stack: { paddingVertical: space.md, gap: space.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stackActions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  names: { flex: 1 },
  note: { fontSize: 14, lineHeight: 19, color: colors.ink, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  status: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
});
