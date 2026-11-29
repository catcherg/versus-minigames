import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme';

type Corner = {
  /** Who stands here: "You", or the opponent's name. */
  name: string;
  /** A score, when there is one to show. */
  value?: string | null;
};

/**
 * The two corners of a match, split on a diagonal: mine on the left in ultramarine, my
 * opponent's on the right in red. It is the app's one loud element, used where a match is the
 * subject of the screen (a challenge, the brief before a round, a result).
 */
export function BoutCard(props: {
  me: Corner;
  them: Corner;
  /** The corner to fade back, e.g. the loser's once a match is settled. */
  dim?: 'me' | 'them' | null;
  accessibilityLabel: string;
}) {
  const { me, them, dim } = props;
  const tall = me.value != null || them.value != null;
  return (
    <View
      style={[styles.card, tall && styles.tall]}
      accessible
      accessibilityLabel={props.accessibilityLabel}
    >
      <View style={styles.mine} />
      <View style={[styles.corner, dim === 'me' && styles.dim]}>
        {tall ? <Text style={styles.value}>{me.value ?? '—'}</Text> : null}
        <Text style={styles.name} numberOfLines={1}>
          {me.name}
        </Text>
      </View>
      <View style={styles.vs}>
        <Text style={styles.vsText}>vs</Text>
      </View>
      <View style={[styles.corner, styles.right, dim === 'them' && styles.dim]}>
        {tall ? <Text style={[styles.value, styles.rightText]}>{them.value ?? '—'}</Text> : null}
        <Text style={[styles.name, styles.rightText]} numberOfLines={1}>
          {them.name}
        </Text>
      </View>
    </View>
  );
}

const SLANT = '-14deg';

const styles = StyleSheet.create({
  card: {
    height: 104,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.rival,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  tall: { height: 148 },
  // My half: a skewed block that runs past the left, top and bottom edges, so only its
  // slanted right edge shows.
  mine: {
    position: 'absolute',
    left: -60,
    top: -10,
    bottom: -10,
    right: '50%',
    backgroundColor: colors.you,
    transform: [{ skewX: SLANT }],
  },
  corner: { flex: 1, justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  dim: { opacity: 0.55 },
  name: { fontSize: 18, fontWeight: '700', color: colors.onDark },
  value: {
    fontFamily: fonts.display,
    fontStyle: 'italic',
    fontSize: 64,
    lineHeight: 66,
    color: colors.onDark,
    fontVariant: ['tabular-nums'],
    paddingRight: 6,
  },
  rightText: { textAlign: 'right' },
  vs: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ skewX: SLANT }],
  },
  vsText: {
    fontFamily: fonts.displayUpright,
    fontSize: 22,
    color: colors.ink,
    transform: [{ skewX: '14deg' }],
  },
});
