// Helpers for the integration tests. They call the Hono app in process against the local
// Supabase stack started by `pnpm test:api:up` (Postgres, Kong, GoTrue, PostgREST, Mailpit).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { type ApiApp, createApp } from '../app.ts';
import type { AppDeps } from '../deps.ts';
import { fakeDeps } from '../testing/fakes.ts';
import { createAccessTokenVerifier } from '../../_shared/supabase.ts';
import { RULES_VERSION } from '../../_shared/game-core.ts';

export type Stack = { url: string; publishableKey: string; secretKey: string; mailpitUrl: string };
export type TestUser = { id: string; email: string; token: string; username: string };

const NO_SESSION = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

/** Reads the `supabase status -o env` output that the test:integration task loads. */
export function readStack(): Stack {
  const pick = (...names: string[]) => {
    for (const n of names) {
      const v = Deno.env.get(n);
      if (v) return v;
    }
    throw new Error(`missing ${names.join(' | ')}: run pnpm test:api:up from the repo root`);
  };
  return {
    url: pick('API_URL'),
    publishableKey: pick('PUBLISHABLE_KEY', 'ANON_KEY'),
    secretKey: pick('SECRET_KEY', 'SERVICE_ROLE_KEY'),
    mailpitUrl:
      Deno.env.get('MAILPIT_URL') ?? Deno.env.get('INBUCKET_URL') ?? 'http://127.0.0.1:54324',
  };
}

export const adminClient = (s: Stack): SupabaseClient =>
  createClient(s.url, s.secretKey, NO_SESSION);
export const anonClient = (s: Stack): SupabaseClient =>
  createClient(s.url, s.publishableKey, NO_SESSION);
/** A client that acts as the user under RLS, the way the phone does. */
export const userClient = (s: Stack, token: string): SupabaseClient =>
  createClient(s.url, s.publishableKey, {
    ...NO_SESSION,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

export function depsFor(s: Stack, overrides: Partial<AppDeps> = {}): AppDeps {
  return fakeDeps({
    admin: adminClient(s),
    verifyAccessToken: createAccessTokenVerifier({
      supabaseUrl: s.url,
      publishableKey: s.publishableKey,
    }),
    ...overrides,
  });
}

export const appFor = (s: Stack, overrides: Partial<AppDeps> = {}): ApiApp =>
  createApp(depsFor(s, overrides));

/** A confirmed user with a real access token, made through the OTP path without email. */
export async function createTestUser(s: Stack): Promise<TestUser> {
  const email = `t-${crypto.randomUUID()}@example.com`;
  const admin = adminClient(s);
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error) throw created.error;
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error) throw link.error;
  const verified = await anonClient(s).auth.verifyOtp({
    email,
    token: link.data.properties.email_otp,
    type: 'email',
  });
  if (verified.error || !verified.data.session) throw verified.error ?? new Error('no session');
  const id = created.data.user.id;
  return {
    id,
    email,
    token: verified.data.session.access_token,
    username: `t_${id.replaceAll('-', '').slice(0, 12)}`,
  };
}

export function call(
  app: ApiApp,
  path: string,
  token: string | null,
  body: unknown,
): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return Promise.resolve(
    app.request(path, { method: 'POST', headers, body: JSON.stringify(body) }),
  );
}

export async function claimProfile(app: ApiApp, u: TestUser): Promise<TestUser> {
  const res = await call(app, '/api/profile/claim', u.token, {
    username: u.username,
    rulesVersion: RULES_VERSION,
  });
  if (res.status !== 200) throw new Error(`claim failed: ${res.status} ${await res.text()}`);
  await res.body?.cancel();
  return u;
}

/** supabase-js keeps timers and connections open; these tests only check behaviour. */
export const LOOSE = { sanitizeOps: false, sanitizeResources: false };
