import { Hono } from 'hono';
import type {
  FriendRemoveResponse,
  FriendRequestResponse,
  FriendRespondResponse,
} from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { readJsonObject, requireUser } from '../middleware.ts';

// A loose cap that only rejects nonsense early. request_friend() normalizes and looks it up.
const MAX_USERNAME_INPUT = 64;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readUserId(body: Record<string, unknown>): string {
  const { userId } = body;
  if (typeof userId !== 'string' || !UUID.test(userId)) {
    throw new ApiFailure('bad_request', 'userId must be a UUID');
  }
  return userId;
}

/** The SQL functions return jsonb. Anything that is not the expected shape is an internal error. */
function asRecord(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null) throw new ApiFailure('internal', 'internal error');
  return data as Record<string, unknown>;
}

function readStatus<S extends string>(row: Record<string, unknown>, allowed: readonly S[]): S {
  const status = allowed.find((s) => s === row.status);
  if (!status || typeof row.friend_id !== 'string') {
    throw new ApiFailure('internal', 'internal error');
  }
  return status;
}

// Every route acts for the caller from the verified token (`userId`), never for an id in the body.
export function friendsRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>()
    .post('/request', requireUser(deps), async (c) => {
      const { username } = await readJsonObject(c);
      if (typeof username !== 'string' || username.length > MAX_USERNAME_INPUT) {
        throw new ApiFailure('bad_request', 'username must be a string');
      }
      const { data, error } = await deps.admin.rpc('request_friend', {
        p_requester: c.get('userId'),
        p_username: username,
      });
      if (error) throw failureFromDb(error);
      const row = asRecord(data);
      const status = readStatus(row, ['pending', 'accepted'] as const);

      // Tell the other person, but only about a request that is new. A duplicate, or asking
      // someone back (which accepts), sends nothing. A failed push never fails the request.
      if (row.created === true && typeof row.requester_username === 'string') {
        try {
          await deps.push.notifyUsers([row.friend_id as string], {
            title: 'Friend request',
            body: `@${row.requester_username} wants to be friends`,
            data: { url: '/friends' },
          });
        } catch {
          console.error('friends: push failed');
        }
      }
      return c.json<FriendRequestResponse>({ friendId: row.friend_id as string, status });
    })
    .post('/respond', requireUser(deps), async (c) => {
      const body = await readJsonObject(c);
      const other = readUserId(body);
      if (typeof body.accept !== 'boolean') {
        throw new ApiFailure('bad_request', 'accept must be a boolean');
      }
      const { data, error } = await deps.admin.rpc('respond_friend', {
        p_responder: c.get('userId'),
        p_other: other,
        p_accept: body.accept,
      });
      if (error) throw failureFromDb(error);
      const row = asRecord(data);
      const status = readStatus(row, ['accepted', 'declined'] as const);
      return c.json<FriendRespondResponse>({ friendId: row.friend_id as string, status });
    })
    .post('/remove', requireUser(deps), async (c) => {
      const other = readUserId(await readJsonObject(c));
      const { data, error } = await deps.admin.rpc('remove_friend', {
        p_user: c.get('userId'),
        p_other: other,
      });
      if (error) throw failureFromDb(error);
      return c.json<FriendRemoveResponse>({ removed: asRecord(data).removed === true });
    });
}
