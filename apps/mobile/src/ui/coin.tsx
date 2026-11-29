import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

/** A coin: a marigold disc with an inner ring. Decoration only, hidden from screen readers. */
export function Coin({ size = 18 }: { size?: number }) {
  const ring = size * 0.56;
  return (
    <View
      style={[styles.coin, { width: size, height: size, borderRadius: size / 2 }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={[
          styles.ring,
          {
            width: ring,
            height: ring,
            borderRadius: ring / 2,
            borderWidth: Math.max(1.5, size * 0.09),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  coin: { backgroundColor: colors.coin, alignItems: 'center', justifyContent: 'center' },
  ring: { borderColor: colors.coinDeep, opacity: 0.55 },
});
