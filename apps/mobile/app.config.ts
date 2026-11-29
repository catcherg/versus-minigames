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
// The EAS project @catcher-dev/versus-minigames, created on 2026-11-11.
const EAS_PROJECT_ID_COMMITTED: string | undefined = 'bc85bd74-5c2d-4796-8680-96b7741f68ee';
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || EAS_PROJECT_ID_COMMITTED;

// Invite link host, e.g. "versus-minigames.me" (build time only, not secret). Unset, which is the
// default for local simulator builds, means invites use the versus:// scheme only, so those
// builds never need the Associated Domains entitlement or an Apple team.
function readInviteHost(): string | undefined {
  const value = process.env.INVITE_HOST;
  if (!value) return undefined;
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(value)) {
    throw new Error(
      `INVITE_HOST must be a bare hostname such as invite.example.com (got "${value}")`,
    );
  }
  return value;
}

const INVITE_HOST = readInviteHost();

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
    // Universal links: https://<INVITE_HOST>/i/<code> opens the app (web/ serves the matching
    // apple-app-site-association file).
    ...(INVITE_HOST ? { associatedDomains: [`applinks:${INVITE_HOST}`] } : {}),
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
    // Push notifications (task 1.5). No options: the defaults are right for iOS.
    'expo-notifications',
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
      { backgroundColor: '#4330E8', image: './assets/images/splash-icon.png', imageWidth: 76 },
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
