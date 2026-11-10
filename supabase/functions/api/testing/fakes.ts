import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppDeps } from '../deps.ts';

/** Dependencies for unit tests: no database, and every token is rejected unless overridden. */
export function fakeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  const admin = {
    rpc(): never {
      throw new Error('no database in unit tests');
    },
  } as unknown as SupabaseClient;
  return {
    admin,
    verifyAccessToken: () => Promise.resolve(null),
    inviteBaseUrl: null,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    now: () => new Date(),
    ...overrides,
  };
}
