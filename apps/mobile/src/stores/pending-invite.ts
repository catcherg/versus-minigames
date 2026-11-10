// Pure module: the storage is passed in, so Vitest can run it in Node.
import type { KeyValueStore } from '../lib/chunked-storage';
import { normalizeInviteCode } from '../lib/invite-code';

export const PENDING_INVITE_KEY = 'versus.pending-invite';

export interface PendingInviteStore {
  /** Remembers an invite code to come back to after sign-in and onboarding. */
  set(code: string): Promise<void>;
  get(): Promise<string | null>;
  clear(): Promise<void>;
}

/**
 * Holds the invite a signed-out person opened. It is kept in memory and in device storage, so
 * it survives the app being closed while they read the sign-in email. Storage failures are
 * ignored: the code then lasts only for this session.
 */
export function createPendingInviteStore(kv: KeyValueStore): PendingInviteStore {
  // undefined: not read from storage yet. null: known to be empty.
  let cached: string | null | undefined;

  return {
    async set(code) {
      const normalized = normalizeInviteCode(code);
      if (!normalized) return;
      cached = normalized;
      try {
        await kv.setItem(PENDING_INVITE_KEY, normalized);
      } catch {
        // Kept in memory only.
      }
    },

    async get() {
      if (cached !== undefined) return cached;
      try {
        const stored = await kv.getItem(PENDING_INVITE_KEY);
        cached = normalizeInviteCode(stored ?? undefined);
        if (stored !== null && cached === null) await kv.removeItem(PENDING_INVITE_KEY);
      } catch {
        cached = null;
      }
      return cached;
    },

    async clear() {
      cached = null;
      try {
        await kv.removeItem(PENDING_INVITE_KEY);
      } catch {
        // Nothing more to do.
      }
    },
  };
}
