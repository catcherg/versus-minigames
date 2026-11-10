// Shared helpers for the demo scripts (demo/mvp branch only). They call the Hono app in process
// against the local Supabase stack, the same way the API integration tests do, so they work
// whether or not `supabase functions serve` is running.
import {
  adminClient,
  anonClient,
  appFor,
  call,
  readStack,
  type Stack,
} from '../../supabase/functions/api/integration/stack.ts';

export { adminClient, appFor, call, readStack, type Stack };

export type DemoUser = { id: string; email: string; username: string; token: string };

/** The demo cast. Ava is the person on the simulator; Ben is driven by `opponent.ts`. */
export const CAST = [
  { email: 'ava@example.com', username: 'ava', displayName: 'Ava' },
  { email: 'ben@example.com', username: 'ben', displayName: 'Ben' },
  { email: 'cam@example.com', username: 'cam', displayName: 'Cam' },
] as const;

/** Signs in as `email` without sending mail, creating the user first if needed. */
export async function signIn(s: Stack, email: string, username: string): Promise<DemoUser> {
  const admin = adminClient(s);
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error && !/already/i.test(created.error.message)) throw created.error;
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error) throw link.error;
  const verified = await anonClient(s).auth.verifyOtp({
    email,
    token: link.data.properties.email_otp,
    type: 'email',
  });
  if (verified.error || !verified.data.session) throw verified.error ?? new Error('no session');
  const { session } = verified.data;
  return { id: session.user.id, email, username, token: session.access_token };
}

/** POSTs to the in-process API and returns the JSON body, throwing on a non-2xx status. */
export async function post<T>(
  app: ReturnType<typeof appFor>,
  path: string,
  token: string,
  body: unknown,
): Promise<T> {
  const res = await call(app, `/api${path}`, token, body);
  const json = await res.json();
  if (!res.ok) throw new Error(`${path} → ${res.status} ${JSON.stringify(json)}`);
  return json as T;
}
