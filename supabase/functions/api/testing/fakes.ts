import type { SupabaseClient } from '@supabase/supabase-js';
import { GAMES, TIMERS } from '../../_shared/game-core.ts';
import type { PushNotification, PushSender } from '../../_shared/push.ts';
import type { AppDeps } from '../deps.ts';

export type RecordedPush = { userIds: string[]; notification: PushNotification };

/** A push sender that records what it was asked to send and sends nothing. */
export function recordingPush(): PushSender & { calls: RecordedPush[] } {
  const calls: RecordedPush[] = [];
  return {
    calls,
    notifyUsers(userIds, notification) {
      calls.push({ userIds, notification });
      return Promise.resolve({ sent: userIds.length, removed: 0 });
    },
  };
}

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
    push: recordingPush(),
    games: GAMES,
    roundLeadMs: TIMERS.LIVE_COUNTDOWN_MS,
    sweepSecret: null,
    ...overrides,
  };
}
