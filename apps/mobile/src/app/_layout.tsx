import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';

import { initSentry, isSentryEnabled } from '@/lib/sentry';

// Before the first render, so errors during startup are captured too.
initSentry();

function RootLayout() {
  return <Stack screenOptions={{ headerTitle: 'Versus' }} />;
}

// Wrap only when Sentry was initialised. Without a DSN, `Sentry.wrap` warns that it ran before init.
export default isSentryEnabled() ? Sentry.wrap(RootLayout) : RootLayout;
