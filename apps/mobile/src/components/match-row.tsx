import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MatchView } from '@/api/types';
import { formatDeadline } from '@/lib/format-time';
import { statusLine } from '@/lib/match-view';

/** One match in a Home list: who it is against, the game and stake, and where it stands. */
export function MatchRow(props: {
  view: MatchView;
  opponentName: string;
  opponentUsername: string;
  gameName: string;
  onPress: () => void;
}) {
  const { view, opponentName, opponentUsername, gameName } = props;
  const status = statusLine(view, opponentUsername, formatDeadline);
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${gameName} against ${opponentName}, ${view.stake} coins. ${status}`}
      testID={`match-row-${view.id}`}
    >
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {opponentName}
        </Text>
        <Text style={styles.detail} numberOfLines={1}>
          {gameName} · {view.stake} coins
        </Text>
        <Text style={styles.status} numberOfLines={1}>
          {status}
        </Text>
      </View>
      <Text style={styles.chevron} accessible={false}>
        ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  pressed: { opacity: 0.5 },
  text: { flex: 1, gap: 1 },
  name: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 14, opacity: 0.6 },
  status: { fontSize: 15, marginTop: 2 },
  chevron: { fontSize: 24, opacity: 0.3 },
});
