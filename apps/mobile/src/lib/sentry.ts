import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

// Direct property access so Expo inlines the value into the bundle at build time.
const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;

/** True when this build has a DSN, so Sentry sends events. Unset in tests, CI and Codespaces. */
export function isSentryEnabled(): boolean {
  return Boolean(SENTRY_DSN);
}

/**
 * The build variant (`development` | `preview` | `production`) from `extra.appVariant` in
 * app.config.ts. APP_VARIANT is not an EXPO_PUBLIC_* var, so it reaches the app via the config.
 */
export function sentryEnvironment(): string {
  const variant: unknown = Constants.expoConfig?.extra?.appVariant;
  return typeof variant === 'string' ? variant : 'development';
}

/** Starts Sentry. A no-op without `EXPO_PUBLIC_SENTRY_DSN`. Call once, before the first render. */
export function initSentry(): void {
  if (!SENTRY_DSN) return;
  Sentry.init({ dsn: SENTRY_DSN, environment: sentryEnvironment(), sendDefaultPii: false });
}
