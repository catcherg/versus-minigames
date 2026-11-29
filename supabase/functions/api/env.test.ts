import { assert, assertEquals, assertThrows } from '@std/assert';
import { readServerEnv } from '../_shared/env.ts';

const getter = (vars: Record<string, string>) => (name: string) => vars[name];
const URL = { SUPABASE_URL: 'http://kong:8000' };

Deno.test('readServerEnv prefers the key dictionaries over singular and legacy names', () => {
  const env = readServerEnv(
    getter({
      ...URL,
      SUPABASE_SECRET_KEYS: '{"default":"sb_secret_dict"}',
      SUPABASE_SECRET_KEY: 'sb_secret_single',
      SUPABASE_SERVICE_ROLE_KEY: 'legacy_service',
      SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_dict"}',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_single',
      SUPABASE_ANON_KEY: 'legacy_anon',
    }),
  );
  assertEquals(env.secretKey, 'sb_secret_dict');
  assertEquals(env.publishableKey, 'sb_publishable_dict');
  assertEquals(env.supabaseUrl, 'http://kong:8000');
});

Deno.test('readServerEnv falls back to the singular names, then the legacy names', () => {
  const single = readServerEnv(
    getter({
      ...URL,
      SUPABASE_SECRET_KEYS: 'not json',
      SUPABASE_SECRET_KEY: 'sb_secret_single',
      SUPABASE_SERVICE_ROLE_KEY: 'legacy_service',
      SUPABASE_PUBLISHABLE_KEYS: '{"other":"x"}',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_single',
      SUPABASE_ANON_KEY: 'legacy_anon',
    }),
  );
  assertEquals(single.secretKey, 'sb_secret_single');
  assertEquals(single.publishableKey, 'sb_publishable_single');

  const legacy = readServerEnv(
    getter({
      ...URL,
      SUPABASE_SERVICE_ROLE_KEY: 'legacy_service',
      SUPABASE_ANON_KEY: 'legacy_anon',
    }),
  );
  assertEquals(legacy.secretKey, 'legacy_service');
  assertEquals(legacy.publishableKey, 'legacy_anon');
});

Deno.test('readServerEnv errors name variables and never values', () => {
  assertThrows(() => readServerEnv(getter({})), Error, 'missing env: SUPABASE_URL');

  const error = assertThrows(
    () => readServerEnv(getter({ ...URL, SUPABASE_ANON_KEY: 'legacy_anon_value' })),
    Error,
    'missing env: SUPABASE_SECRET_KEYS | SUPABASE_SECRET_KEY | SUPABASE_SERVICE_ROLE_KEY',
  );
  assert(!error.message.includes('legacy_anon_value'));
  assert(!error.message.includes('kong'));
});

Deno.test('readServerEnv reads the optional Expo access token', () => {
  const keys = { ...URL, SUPABASE_SECRET_KEY: 's', SUPABASE_PUBLISHABLE_KEY: 'p' };
  assertEquals(readServerEnv(getter(keys)).expoAccessToken, null);
  assertEquals(
    readServerEnv(getter({ ...keys, EXPO_ACCESS_TOKEN: 'expo' })).expoAccessToken,
    'expo',
  );
});

Deno.test('readServerEnv reads the optional invite base URL', () => {
  const keys = { ...URL, SUPABASE_SECRET_KEY: 's', SUPABASE_PUBLISHABLE_KEY: 'p' };
  assertEquals(readServerEnv(getter(keys)).inviteBaseUrl, null);
  assertEquals(
    readServerEnv(getter({ ...keys, INVITE_BASE_URL: 'https://example.test//' })).inviteBaseUrl,
    'https://example.test',
  );
});

Deno.test('readServerEnv reads the sweep secret, or null when it is unset', () => {
  const keys = { ...URL, SUPABASE_SECRET_KEY: 'sb_secret', SUPABASE_PUBLISHABLE_KEY: 'sb_pub' };
  assertEquals(readServerEnv(getter(keys)).sweepSecret, null);
  assertEquals(readServerEnv(getter({ ...keys, SWEEP_SECRET: '' })).sweepSecret, null);
  assertEquals(
    readServerEnv(getter({ ...keys, SWEEP_SECRET: 'sweep-value' })).sweepSecret,
    'sweep-value',
  );
});

Deno.test('readServerEnv errors never contain the sweep secret', () => {
  const err = assertThrows(() => readServerEnv(getter({ ...URL, SWEEP_SECRET: 'sweep-value' })));
  assert(err instanceof Error && !err.message.includes('sweep-value'));
});
