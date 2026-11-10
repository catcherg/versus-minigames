import * as Sentry from '@sentry/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { SessionProvider, useSession } from '@/auth/session-provider';
import { queryClient } from '@/lib/query-client';
import { initSentry, isSentryEnabled } from '@/lib/sentry';

// Before the first render, so errors during startup are captured too.
initSentry();
// Keep the splash up until the stored session has been read, so there is no sign-in flash.
void SplashScreen.preventAutoHideAsync();

function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RootNavigator />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const auth = useSession();
  const signedIn = auth.status === 'signedIn';

  useEffect(() => {
    if (auth.status !== 'loading') void SplashScreen.hideAsync();
  }, [auth.status]);

  return (
    <Stack screenOptions={{ headerTitle: 'Versus' }}>
      {/* redirectTo is explicit: the default target is the anchor route, `index`, which is itself
          guarded while signed out, and that ends in "Unmatched Route". */}
      <Stack.Protected guard={!signedIn} redirectTo="/">
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn} redirectTo="/sign-in">
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={__DEV__}>
        <Stack.Screen name="debug" />
      </Stack.Protected>
    </Stack>
  );
}

// Wrap only when Sentry was initialised. Without a DSN, `Sentry.wrap` warns that it ran before init.
export default isSentryEnabled() ? Sentry.wrap(RootLayout) : RootLayout;
