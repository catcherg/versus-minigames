import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MatchView } from '@/api/types';
import { formatDeadline } from '@/lib/format-time';
import { outcomeFor, statusLine } from '@/lib/match-view';
import { colors, radius, space, type } from '@/theme';
import { Avatar } from '@/ui/avatar';

/** One match in a Home list: who it is against, the game and stake, and where it stands. */
export function MatchRow(props: {
  view: MatchView;
  opponentName: string;
  opponentUsername: string;
  gameName: string;
  /** Set when the match waits on me: the word for what I do next ("Play", "Answer"). */
  action?: string;
  onPress: () => void;
}) {
  const { view, opponentName, opponentUsername, gameName, action } = props;
  const status = statusLine(view, opponentUsername, formatDeadline);
  const outcome = view.status === 'settled' ? outcomeFor(view) : null;
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${gameName} against ${opponentName}, ${view.stake} coins. ${status}`}
      testID={`match-row-${view.id}`}
    >
      <Avatar name={opponentName} tone={action ? 'rival' : 'neutral'} />
      <View style={styles.text}>
        <Text style={type.label} numberOfLines={1}>
          {opponentName}
        </Text>
        <Text style={type.small} numberOfLines={1}>
          {gameName}, {view.stake} coins
        </Text>
        <Text
          style={[
            styles.status,
            outcome?.kind === 'won' && styles.won,
            outcome?.kind === 'lost' && styles.lost,
          ]}
          numberOfLines={1}
        >
          {status}
        </Text>
      </View>
      {action ? (
        <View style={styles.action} accessible={false}>
          <Text style={styles.actionText}>{action}</Text>
        </View>
      ) : (
        <Text style={styles.chevron} accessible={false}>
          ›
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 76,
    paddingVertical: space.md,
  },
  pressed: { opacity: 0.5 },
  text: { flex: 1, gap: 1 },
  status: { fontSize: 14, lineHeight: 19, color: colors.ink, marginTop: 2 },
  won: { color: colors.gain, fontWeight: '700' },
  lost: { color: colors.rivalText, fontWeight: '700' },
  action: {
    minHeight: 36,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.you,
    justifyContent: 'center',
  },
  actionText: { fontSize: 15, fontWeight: '700', color: colors.onDark },
  chevron: { fontSize: 26, color: colors.line },
});
