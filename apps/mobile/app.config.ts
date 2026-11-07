import type { ExpoConfig } from 'expo/config';

// Build variant. EAS build profiles set APP_VARIANT (eas.json); unset means a local dev build.
const APP_VARIANTS = ['development', 'preview', 'production'] as const;
type AppVariant = (typeof APP_VARIANTS)[number];

function readAppVariant(): AppVariant {
  const value = process.env.APP_VARIANT ?? 'development';
  const variant = APP_VARIANTS.find((v) => v === value);
  if (!variant) {
    throw new Error(`APP_VARIANT must be one of ${APP_VARIANTS.join(', ')} (got "${value}")`);
  }
  return variant;
}

const APP_VARIANT = readAppVariant();
const IS_DEVELOPMENT = APP_VARIANT === 'development';

// EAS project id (not a secret). `eas init` cannot edit a dynamic config, so it prints the id
// instead: paste it here and commit it, or set EAS_PROJECT_ID to use a different Expo project.
const EAS_PROJECT_ID_COMMITTED: string | undefined = undefined;
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || EAS_PROJECT_ID_COMMITTED;

const config: ExpoConfig = {
  name: 'Versus',
  slug: 'versus-minigames',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'versus',
  userInterfaceStyle: 'automatic',
  ios: {
    icon: './assets/expo.icon',
    bundleIdentifier: 'com.versusminigames.app',
  },
  android: {
    package: 'com.versusminigames.app',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-build-properties',
      {
        // Android blocks cleartext HTTP by default. Development builds call the local Supabase
        // stack at http://10.0.2.2:54321 from the emulator, so only they may use plain HTTP.
        android: { usesCleartextTraffic: IS_DEVELOPMENT },
      },
    ],
    [
      'expo-splash-screen',
      { backgroundColor: '#208AEF', image: './assets/images/splash-icon.png', imageWidth: 76 },
    ],
    [
      '@sentry/react-native/expo',
      {
        url: 'https://sentry.io/',
        // Org and project slugs are not secret, but they come from the build env so forks and
        // Sentry-less builds need no edits. Unset, sentry-cli falls back to the same env vars.
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        // Release builds upload source maps with SENTRY_AUTH_TOKEN (an EAS secret, never in git).
        // Without the token, skip the upload so local and CI release builds still succeed.
        // Debug builds (dev client) never upload.
        disableAutoUpload: !process.env.SENTRY_AUTH_TOKEN,
      },
    ],
  ],
  extra: {
    // Read at runtime through expo-constants (src/lib/sentry.ts). Only EXPO_PUBLIC_* env vars
    // are inlined into the JS bundle, so the variant travels in the app config instead.
    appVariant: APP_VARIANT,
    ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
  },
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
