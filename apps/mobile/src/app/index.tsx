import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function Home() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Versus Minigames</Text>
      <Text style={styles.subtitle}>Phase 0 scaffold</Text>
      {__DEV__ ? (
        <Link href="/debug" style={styles.link}>
          Debug: game-core versions
        </Link>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { fontSize: 28, fontWeight: '700' },
  subtitle: { fontSize: 16, opacity: 0.6 },
  link: { marginTop: 16, fontSize: 16, color: '#208AEF' },
});
