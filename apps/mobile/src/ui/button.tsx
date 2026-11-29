import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import Animated from 'react-native-reanimated';

import { colors, radius, space } from '@/theme';

import { PRESS_MS } from './motion';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

/**
 * The one button. `primary` is the screen's main action (one per screen), `secondary` an
 * outlined alternative, `ghost` a text action and `danger` a text action that destroys or
 * gives something up. It gives a little under the finger: the response starts on press-in.
 */
export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: 'lg' | 'sm';
  disabled?: boolean;
  busy?: boolean;
  /** Stretch to the container's width. On by default for large buttons. */
  wide?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const variant = props.variant ?? 'primary';
  const size = props.size ?? 'lg';
  const busy = props.busy ?? false;
  const off = (props.disabled ?? false) || busy;
  const filled = variant === 'primary';
  return (
    <Pressable
      style={(props.wide ?? size === 'lg') && styles.wide}
      onPress={props.onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={{ disabled: off, busy }}
      hitSlop={size === 'sm' ? 4 : undefined}
      pressRetentionOffset={12}
      testID={props.testID}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            styles.base,
            size === 'lg' ? styles.lg : styles.sm,
            variant === 'primary' && styles.primary,
            variant === 'secondary' && styles.secondary,
            off && styles.off,
            {
              transform: [{ scale: pressed ? 0.97 : 1 }],
              opacity: off ? 0.4 : pressed ? 0.85 : 1,
              transitionProperty: ['transform', 'opacity'],
              transitionDuration: PRESS_MS,
              transitionTimingFunction: 'ease-out',
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={filled ? colors.onDark : colors.youText} />
          ) : (
            <Text
              style={[
                size === 'lg' ? styles.textLg : styles.textSm,
                filled && styles.textOnFill,
                variant === 'secondary' && styles.textSecondary,
                variant === 'danger' && styles.textDanger,
              ]}
            >
              {props.label}
            </Text>
          )}
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  lg: { minHeight: 54, borderRadius: radius.lg, paddingHorizontal: space.xl },
  // 44 pt is the smallest comfortable touch target on iOS.
  sm: { minHeight: 44, borderRadius: radius.md, paddingHorizontal: space.md },
  wide: { alignSelf: 'stretch' },
  primary: { backgroundColor: colors.you },
  secondary: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.line },
  off: {},
  textLg: { fontSize: 17, fontWeight: '700', color: colors.youText },
  textSm: { fontSize: 15, fontWeight: '700', color: colors.youText },
  textOnFill: { color: colors.onDark },
  textSecondary: { color: colors.ink },
  textDanger: { color: colors.rivalText },
});
