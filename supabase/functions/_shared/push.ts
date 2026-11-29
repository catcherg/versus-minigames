// Sends push notifications through the Expo push service (docs.expo.dev/push-notifications/
// sending-notifications). Best effort by design: a failed push must never fail the request that
// caused it, so nothing in here throws.
import type { SupabaseClient } from '@supabase/supabase-js';

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Expo accepts at most 100 messages per request. */
const MAX_BATCH = 100;
const DEFAULT_TIMEOUT_MS = 3_000;

/** `data.url` is an in-app route. The app only follows routes from its own allowlist. */
export type PushRoute =
  '/friends' | `/challenge/${string}` | `/match/${string}` | `/match/${string}/results`;
export type PushNotification = { title: string; body: string; data: { url: PushRoute } };

export interface TokenStore {
  listTokens(userIds: string[]): Promise<string[]>;
  deleteTokens(tokens: string[]): Promise<void>;
}

export interface PushSender {
  /** Best effort: never throws, and gives up on a slow push service after about 3 s. */
  notifyUsers(
    userIds: string[],
    notification: PushNotification,
  ): Promise<{ sent: number; removed: number }>;
}

/** Reads and prunes `push_tokens` with the service-role client. */
export function createSupabaseTokenStore(admin: SupabaseClient): TokenStore {
  return {
    async listTokens(userIds) {
      const { data, error } = await admin
        .from('push_tokens')
        .select('token')
        .in('user_id', userIds);
      if (error) throw new Error('could not read push tokens');
      return (data as { token: string }[]).map((row) => row.token);
    },
    async deleteTokens(tokens) {
      const { error } = await admin.from('push_tokens').delete().in('token', tokens);
      if (error) throw new Error('could not delete push tokens');
    },
  };
}

type Ticket = { status?: unknown; details?: { error?: unknown } };

function readTickets(body: unknown, expected: number): Ticket[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const { data } = body as { data?: unknown };
  if (!Array.isArray(data) || data.length !== expected) return null;
  return data as Ticket[];
}

export function createExpoPushSender(opts: {
  tokens: TokenStore;
  fetch?: typeof fetch;
  /** Expo "enhanced push security" access token. Optional. */
  accessToken?: string | null;
  timeoutMs?: number;
}): PushSender {
  const fetchFn = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  /** Sends one batch. Returns its tickets, or null when the batch failed as a whole. */
  async function sendBatch(tokens: string[], n: PushNotification): Promise<Ticket[] | null> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
    };
    if (opts.accessToken) headers.Authorization = `Bearer ${opts.accessToken}`;
    const messages = tokens.map((to) => ({
      to,
      title: n.title,
      body: n.body,
      data: n.data,
      sound: 'default',
      channelId: 'default',
    }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(EXPO_PUSH_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(messages),
        signal: controller.signal,
      });
      if (!res.ok) {
        await res.body?.cancel();
        return null;
      }
      return readTickets(await res.json(), tokens.length);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async notifyUsers(userIds, notification) {
      const result = { sent: 0, removed: 0 };
      try {
        if (userIds.length === 0) return result;
        const tokens = [...new Set(await opts.tokens.listTokens(userIds))];
        const dead: string[] = [];

        for (let start = 0; start < tokens.length; start += MAX_BATCH) {
          const batch = tokens.slice(start, start + MAX_BATCH);
          const tickets = await sendBatch(batch, notification);
          if (!tickets) continue;
          tickets.forEach((ticket, i) => {
            if (ticket.status === 'ok') result.sent += 1;
            // The app was uninstalled or the token expired: stop sending to it.
            else if (ticket.details?.error === 'DeviceNotRegistered') dead.push(batch[i]);
          });
        }

        if (dead.length > 0) {
          await opts.tokens.deleteTokens(dead);
          result.removed = dead.length;
        }
      } catch {
        // Best effort. Log the fact only: tokens and bodies stay out of the logs.
        console.error('push: notifyUsers failed');
      }
      return result;
    },
  };
}
