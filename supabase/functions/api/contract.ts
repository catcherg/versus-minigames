// HTTP contract of the `api` Edge Function. Types only: the app re-exports this file as types,
// so it must never contain runtime code or imports.

export type ApiErrorCode =
  | 'bad_request' // 400: body is not a JSON object, or a field has the wrong type
  | 'unauthorized' // 401: missing or invalid access token
  | 'profile_required' // 403: caller has not claimed a profile yet
  | 'not_recipient' // 403: only the person who received a request can answer it
  | 'not_friends' // 403: challenges are friends-only
  | 'not_found' // 404: unknown route
  | 'match_not_found' // 404: no such match, or the caller is not in it
  | 'user_not_found' // 404
  | 'request_not_found' // 404
  | 'invite_not_found' // 404
  | 'username_taken' // 409
  | 'profile_exists' // 409: caller already claimed a different username
  | 'already_friends' // 409
  | 'invite_used' // 409
  | 'insufficient_funds' // 409: the stake is more than the caller's balance
  | 'match_not_pending' // 409: the challenge was already answered
  | 'match_not_active' // 409
  | 'not_playing' // 409: the caller has not started their round
  | 'invite_expired' // 410
  | 'payload_too_large' // 413: body over 4,096 bytes (LIMITS.MAX_ACTION_BYTES)
  | 'invalid_username' // 422
  | 'invalid_display_name' // 422
  | 'self_request' // 422
  | 'own_invite' // 422
  | 'game_not_available' // 422
  | 'invalid_stake' // 422: not a multiple of 5 within the game's min and max stake
  | 'invalid_action' // 422: the game's rules rejected the action
  | 'internal'; // 500: never carries database details

export type ApiErrorBody = { error: { code: ApiErrorCode; message: string } };

export type PublicProfile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

// POST /api/profile/claim
export type ClaimProfileRequest = { username: string; displayName?: string };
export type ClaimProfileResponse = { profile: PublicProfile };

// POST /api/friends/request · /respond · /remove
export type FriendRequestRequest = { username: string };
/** `accepted` when the other person had already asked the caller, or they are friends already. */
export type FriendRequestResponse = { friendId: string; status: 'pending' | 'accepted' };
export type FriendRespondRequest = { userId: string; accept: boolean };
export type FriendRespondResponse = { friendId: string; status: 'accepted' | 'declined' };
export type FriendRemoveRequest = { userId: string };
/** Also withdraws the caller's own pending request. `false` when there was nothing to remove. */
export type FriendRemoveResponse = { removed: boolean };

// POST /api/invites · /api/invites/accept
export type CreateInviteRequest = Record<string, never>; // task 3.5 adds { gameId, stake }
/** `url` is https://<invite host>/i/<code>, or versus://i/<code> when no host is configured. */
export type CreateInviteResponse = { code: string; url: string; expiresAt: string };
export type AcceptInviteRequest = { code: string };
export type AcceptInviteResponse = { inviter: PublicProfile; status: 'accepted' };

// ---- DEMO SLICE (demo/mvp): one async dev_tap match. Phase 3 replaces these. ----

// POST /api/challenges
export type CreateChallengeRequest = { opponentId: string; stake: number; gameId?: 'dev_tap' };
export type CreateChallengeResponse = { matchId: string };
// POST /api/challenges/:id/respond
export type RespondChallengeRequest = { accept: boolean };
export type RespondChallengeResponse = { matchId: string; status: 'active' | 'declined' };

// POST /api/matches/:id/start. Starts the caller's clock; calling again returns the same clock.
export type StartMatchResponse = {
  gameId: 'dev_tap';
  roundLimitMs: number;
  serverNowMs: number;
  startedAtMs: number;
  deadlineAtMs: number;
  finished: boolean;
};

// POST /api/matches/:id/action. Inputs only: there is no score field anywhere in a request.
export type MatchActionRequest = { action: { type: 'tap' } };
export type MatchActionResponse = {
  /** Null when the round was already over: the action only closed the round. */
  outcome: { counted: boolean; taps: number } | null;
  score: number;
  finished: boolean;
  /** True once both players have finished and the coins have moved. */
  settled: boolean;
};

/** `matches.result`, written by the server at settlement and read by the app under RLS. */
export type MatchResult = {
  scores: Record<string, number>;
  pot: number;
  fee: number;
  winner_receives: number;
};
