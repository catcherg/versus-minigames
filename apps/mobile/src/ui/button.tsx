import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius, space } from '@/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

/**
 * The one button. `primary` is the screen's main action (one per screen), `secondary` an
 * outlined alternative, `ghost` a text action and `danger` a text action that destroys or
 * gives something up.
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
      style={({ pressed }) => [
        styles.base,
        size === 'lg' ? styles.lg : styles.sm,
        (props.wide ?? size === 'lg') && styles.wide,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        off && styles.off,
        pressed && styles.pressed,
      ]}
      onPress={props.onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={{ disabled: off, busy }}
      hitSlop={size === 'sm' ? 6 : undefined}
      testID={props.testID}
    >
      {busy ? (
        <ActivityIndicator color={filled ? colors.onDark : colors.you} />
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  lg: { minHeight: 54, borderRadius: radius.lg, paddingHorizontal: space.xl },
  sm: { minHeight: 38, borderRadius: radius.md, paddingHorizontal: space.md },
  wide: { alignSelf: 'stretch' },
  primary: { backgroundColor: colors.you },
  secondary: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.line },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  textLg: { fontSize: 17, fontWeight: '700', color: colors.you },
  textSm: { fontSize: 15, fontWeight: '700', color: colors.you },
  textOnFill: { color: colors.onDark },
  textSecondary: { color: colors.ink },
  textDanger: { color: colors.rivalText },
});
