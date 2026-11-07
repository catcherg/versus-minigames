import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';

import { initSentry } from '@/lib/sentry';

// Before the first render, so errors during startup are captured too.
initSentry();

function RootLayout() {
  return <Stack screenOptions={{ headerTitle: 'Versus' }} />;
}

export default Sentry.wrap(RootLayout);
