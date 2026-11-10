import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSession } from '@/auth/session-provider';
import { signOut } from '@/lib/sign-out';

// Temporary signed-in screen. Phase 1 PR 4 replaces it with onboarding and the tabs.
export default function Home() {
  const auth = useSession();
  const [error, setError] = useState<string | null>(null);
  const email = auth.status === 'signedIn' ? auth.session.user.email : undefined;

  async function onSignOut() {
    setError(null);
    try {
      await signOut();
    } catch {
      setError("Couldn't sign out. Check your connection and try again.");
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Versus Minigames</Text>
      <Text style={styles.subtitle} testID="signed-in-as">
        Signed in as {email ?? 'unknown'}
      </Text>
      <Pressable
        style={styles.button}
        onPress={onSignOut}
        accessibilityRole="button"
        testID="sign-out"
      >
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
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
  title: { fontSize: 28, fontWeight: '700' },
  subtitle: { fontSize: 16, opacity: 0.6 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, marginTop: 8 },
  buttonText: { fontSize: 17, color: '#C62828', fontWeight: '600' },
  error: { color: '#C62828', fontSize: 15, textAlign: 'center' },
  link: { marginTop: 16, fontSize: 16, color: '#208AEF' },
});
