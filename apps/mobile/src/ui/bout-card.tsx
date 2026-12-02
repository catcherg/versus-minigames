import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInLeft } from 'react-native-reanimated';

import { colors, fonts, radius, space } from '@/theme';

import { EASE_OUT } from './motion';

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
  /**
   * Play the card's entrance: my corner slides in and the badge lands after it. For the moment
   * a result is shown, nowhere else. Skipped when the phone has Reduce Motion on.
   */
  reveal?: boolean;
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
      <Animated.View
        style={StyleSheet.absoluteFill}
        entering={props.reveal ? SlideInLeft.duration(420).easing(EASE_OUT) : undefined}
      >
        <View style={styles.mine} />
      </Animated.View>
      <View style={[styles.corner, dim === 'me' && styles.dim]}>
        {tall ? (
          <Text style={styles.value} {...FIT_ONE_LINE}>
            {me.value ?? '—'}
          </Text>
        ) : null}
        <Text style={styles.name} numberOfLines={1}>
          {me.name}
        </Text>
      </View>
      <Animated.View
        style={styles.vs}
        entering={props.reveal ? FadeIn.delay(260).duration(200) : undefined}
      >
        <Text style={styles.vsText}>vs</Text>
      </Animated.View>
      <View style={[styles.corner, styles.right, dim === 'them' && styles.dim]}>
        {tall ? (
          <Text style={[styles.value, styles.rightText]} {...FIT_ONE_LINE}>
            {them.value ?? '—'}
          </Text>
        ) : null}
        <Text style={[styles.name, styles.rightText]} numberOfLines={1}>
          {them.name}
        </Text>
      </View>
    </View>
  );
}

const SLANT = '-14deg';

// A score of four or five digits (Word Race) is wider than its corner at full size: keep it on
// one line and let the type shrink to fit.
const FIT_ONE_LINE = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.45 };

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
    fontSize: 64,
    lineHeight: 66,
    color: colors.onDark,
    fontVariant: ['tabular-nums'],
    paddingRight: 6,
    alignSelf: 'stretch',
  },
  rightText: { textAlign: 'right' },
  vs: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ skewX: SLANT }],
  },
  vsText: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: '#15112E',
    transform: [{ skewX: '14deg' }],
  },
});
