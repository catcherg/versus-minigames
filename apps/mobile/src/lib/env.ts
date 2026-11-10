// Public client configuration. Each variable is read with direct property access so Expo inlines
// it into the bundle at build time. Nothing here is secret: the publishable key is safe to ship,
// and the secret (service-role) key never reaches the app.

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set (see apps/mobile/.env.example)`);
  return value;
}

export const clientEnv = {
  /** Base URL of the `api` Edge Function, without a trailing slash. */
  apiUrl: required('EXPO_PUBLIC_API_URL', process.env.EXPO_PUBLIC_API_URL).replace(/\/+$/, ''),
  supabaseUrl: required('EXPO_PUBLIC_SUPABASE_URL', process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabasePublishableKey: required(
    'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  ),
};
