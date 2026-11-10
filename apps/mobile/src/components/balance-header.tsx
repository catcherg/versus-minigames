import { StyleSheet, Text, View } from 'react-native';

import { useWalletBalance } from '@/hooks/use-wallet';
import { formatCoins } from '@/lib/wallet';

/** My coin balance. Shown on Home and at the top of the Wallet tab. */
export function BalanceHeader() {
  const balance = useWalletBalance();
  return (
    <View style={styles.box} accessible accessibilityLabel={`${balance.data ?? 0} coins`}>
      <Text style={styles.amount} testID="wallet-balance">
        {balance.data === undefined ? '—' : formatCoins(balance.data)}
      </Text>
      <Text style={styles.unit}>coins</Text>
      <Text style={styles.note}>Virtual coins. No cash value.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: 2, paddingVertical: 8 },
  amount: { fontSize: 44, fontWeight: '700', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 16, fontWeight: '600' },
  note: { fontSize: 13, opacity: 0.6, marginTop: 4 },
});
