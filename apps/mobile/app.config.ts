import type { ExpoConfig } from 'expo/config';

// Build variant. EAS build profiles set APP_VARIANT (task 0.7); unset means a local dev build.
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

const IS_DEVELOPMENT = readAppVariant() === 'development';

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
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
