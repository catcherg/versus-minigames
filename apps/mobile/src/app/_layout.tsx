import * as Sentry from '@sentry/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { SessionProvider, useSession } from '@/auth/session-provider';
import { useMatchesSync } from '@/hooks/use-matches';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useWalletSync } from '@/hooks/use-wallet';
import { queryClient } from '@/lib/query-client';
import { initSentry, isSentryEnabled } from '@/lib/sentry';
import { colors, fonts, layout, type } from '@/theme';
import { Button } from '@/ui/button';

// Before the first render, so errors during startup are captured too.
initSentry();
// Keep the splash up until the stored session has been read, so there is no sign-in flash.
void SplashScreen.preventAutoHideAsync();
// Show pushes that arrive while the app is open (the default is to hide them).
Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
});

function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* The app has one light theme, so the status bar is always dark. */}
      <StatusBar style="dark" />
      <SessionProvider>
        <RootNavigator />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const auth = useSession();
  const profile = useMyProfile();
  const signedIn = auth.status === 'signedIn';
  const hasProfile = signedIn && profile.isSuccess && profile.data !== null;
  // Auth is known and, when signed in, the profile query has settled (found, missing or failed).
  const ready = auth.status === 'signedOut' || (signedIn && !profile.isPending);

  // Follow my balance and my matches over Realtime for as long as I am signed in. They live
  // here and not in the tabs layout, because a deep link or a cold start can open a match or a
  // result with the tabs never mounted. Both do nothing while signed out.
  useWalletSync();
  useMatchesSync();

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // The stack only mounts once we know which of the three states applies, so every guard below
  // can name a redirect target that is open.
  if (!ready) {
    return (
      <View style={layout.center}>
        <ActivityIndicator accessibilityLabel="Loading" color={colors.you} />
      </View>
    );
  }
  if (signedIn && profile.isError) {
    return (
      <View style={layout.center}>
        <Text style={type.title}>Can&apos;t reach Versus</Text>
        <Text style={[type.bodySoft, styles.centered]}>Check your connection and try again.</Text>
        <Button
          label="Try again"
          variant="secondary"
          wide={false}
          onPress={() => void profile.refetch()}
          testID="retry-profile"
        />
      </View>
    );
  }

  // Signed out → (auth). Signed in without a profile → onboarding. With a profile → (tabs).
  // redirectTo is explicit on every guard: the default target is the anchor route, which is
  // guarded itself in two of the three states, and that ends in "Unmatched Route".
  const home = !signedIn ? '/sign-in' : hasProfile ? '/' : '/onboarding';
  return (
    <Stack
      screenOptions={{
        headerTitle: 'Versus',
        headerStyle: { backgroundColor: colors.paper },
        headerShadowVisible: false,
        headerTintColor: colors.you,
        headerTitleStyle: {
          fontFamily: fonts.display,
          fontSize: 22,
          color: colors.ink,
        },
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      <Stack.Protected guard={!signedIn} redirectTo={home}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !hasProfile} redirectTo={home}>
        <Stack.Screen name="onboarding" options={{ headerTitle: 'Welcome' }} />
      </Stack.Protected>
      <Stack.Protected guard={hasProfile} redirectTo={home}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="challenge/new"
          options={{ headerTitle: 'New challenge', headerBackTitle: 'Back' }}
        />
        <Stack.Screen
          name="challenge/[id]"
          options={{ headerTitle: 'Challenge', headerBackTitle: 'Back' }}
        />
        <Stack.Screen
          name="match/[id]/index"
          options={{ headerTitle: 'Match', headerBackTitle: 'Back' }}
        />
        <Stack.Screen
          name="match/[id]/results"
          options={{ headerTitle: 'Result', headerBackTitle: 'Back' }}
        />
      </Stack.Protected>
      {/* Outside every guard: an invite link must open in any sign-in state. */}
      <Stack.Screen name="i/[code]" options={{ headerTitle: 'Invite', headerBackTitle: 'Back' }} />
      <Stack.Screen name="rules" options={{ headerTitle: 'Rules', headerBackTitle: 'Back' }} />
      <Stack.Protected guard={__DEV__}>
        <Stack.Screen name="debug" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({ centered: { textAlign: 'center' } });

// Wrap only when Sentry was initialised. Without a DSN, `Sentry.wrap` warns that it ran before init.
export default isSentryEnabled() ? Sentry.wrap(RootLayout) : RootLayout;
