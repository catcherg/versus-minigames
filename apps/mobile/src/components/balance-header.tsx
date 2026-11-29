import { StyleSheet, Text, View } from 'react-native';

import { useWalletBalance } from '@/hooks/use-wallet';
import { formatCoins } from '@/lib/wallet';
import { colors, fonts, radius, space } from '@/theme';
import { Coin } from '@/ui/coin';

/** My coin balance. Shown on Home and at the top of the Wallet tab. */
export function BalanceHeader() {
  const balance = useWalletBalance();
  return (
    <View style={styles.panel} accessible accessibilityLabel={`${balance.data ?? 0} coins`}>
      <View style={styles.line}>
        <Coin size={34} />
        <Text style={styles.amount} testID="wallet-balance">
          {balance.data === undefined ? '—' : formatCoins(balance.data)}
        </Text>
      </View>
      <Text style={styles.note}>Virtual coins. No cash value.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.panel,
    borderRadius: radius.lg,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg + 2,
    gap: 2,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  amount: {
    fontFamily: fonts.display,
    fontSize: 60,
    lineHeight: 64,
    color: colors.onDark,
    fontVariant: ['tabular-nums'],
    paddingRight: 6,
  },
  note: { fontSize: 14, color: colors.onDarkSoft },
});
