// Expo's default Metro config (it already handles the pnpm monorepo) plus Sentry's serializer,
// which adds Debug IDs to bundles and source maps so Sentry can match uploaded maps to events.
// Docs: https://docs.sentry.io/platforms/react-native/manual-setup/expo/
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
