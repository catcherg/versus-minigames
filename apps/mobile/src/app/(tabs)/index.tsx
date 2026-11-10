import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { BalanceHeader } from '@/components/balance-header';
import { useMyProfile } from '@/hooks/use-my-profile';

// Placeholder Home. Phase 3 (task 3.7) fills it with challenges, your turn and recent results.
export default function Home() {
  const profile = useMyProfile();
  return (
    <View style={styles.container}>
      <Text style={styles.title} testID="home-greeting">
        Hi, {profile.data?.displayName ?? 'there'}
      </Text>
      <BalanceHeader />
      <Text style={styles.subtitle}>Matches are coming next.</Text>
      {__DEV__ ? (
        <Link href="/debug" style={styles.link}>
          Debug: game-core versions
        </Link>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  title: { fontSize: 28, fontWeight: '700', textAlign: 'center' },
  subtitle: { fontSize: 16, opacity: 0.6, textAlign: 'center' },
  link: { marginTop: 16, fontSize: 16, color: '#208AEF' },
});
