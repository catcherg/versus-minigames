// HTTP contract of the `api` Edge Function. Types only: the app re-exports this file as types,
// so it must never contain runtime code or imports.

export type ApiErrorCode =
  | 'bad_request' // 400: body is not a JSON object, or a field has the wrong type
  | 'unauthorized' // 401: missing or invalid access token
  | 'profile_required' // 403: caller has not claimed a profile yet
  | 'not_recipient' // 403: only the person who received a request can answer it
  | 'not_friends' // 403: challenges only go to accepted friends
  | 'not_challenger' // 403: only the challenger can cancel
  | 'not_found' // 404: unknown route
  | 'user_not_found' // 404
  | 'request_not_found' // 404
  | 'invite_not_found' // 404
  | 'match_not_found' // 404: unknown match, or the caller is not in it
  | 'username_taken' // 409
  | 'profile_exists' // 409: caller already claimed a different username
  | 'already_friends' // 409
  | 'invite_used' // 409
  | 'refill_not_needed' // 409: balance is at or above the refill threshold
  | 'refill_cooldown' // 409: a refill was claimed less than 24 h ago
  | 'rules_version_mismatch' // 409: the app showed another rules version than the server's
  | 'game_not_available' // 409: unknown or disabled game
  | 'insufficient_funds' // 409: the stake is more than the balance
  | 'guardrail_confirmation_required' // 409: rating gap of 300 or more; resend with confirmGuardrail
  | 'match_not_pending' // 409
  | 'match_not_active' // 409
  | 'play_window_closed' // 409: the 24 h to play are over
  | 'not_playing' // 409: the caller's round has not started, is finished, or was forfeited
  | 'round_not_started' // 409: the 3 s countdown is still running
  | 'round_over' // 409: the round's time is up
  | 'seq_conflict' // 409: seq is not the next expected action number
  | 'invite_expired' // 410
  | 'challenge_expired' // 410: the 24 h to respond are over
  | 'payload_too_large' // 413: body over 4,096 bytes (LIMITS.MAX_ACTION_BYTES)
  | 'invalid_username' // 422
  | 'invalid_display_name' // 422
  | 'self_request' // 422
  | 'own_invite' // 422
  | 'invalid_stake' // 422: outside the game's range, or not a multiple of 5
  | 'stake_over_limit' // 422: above the guardrail cap for these two players
  | 'invalid_action' // 422: the game refused the action
  | 'internal'; // 500: never carries database details

export type ApiErrorBody = { error: { code: ApiErrorCode; message: string } };

export type PublicProfile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

// POST /api/profile/claim
/** `rulesVersion` is the rules page version the person accepted; it must be the current one. */
export type ClaimProfileRequest = { username: string; displayName?: string; rulesVersion: number };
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

// POST /api/wallet/refill
export type WalletRefillRequest = Record<string, never>;
export type WalletRefillResponse = { balance: number; nextRefillAt: string };

// ---- Matches (Phase 3). No request type has a score field: the server computes every score.

export type MatchStatus =
  'pending' | 'declined' | 'cancelled' | 'expired' | 'active' | 'settled' | 'void';
export type PlayerStatus = 'waiting' | 'playing' | 'finished' | 'forfeited';

// POST /api/challenges
export type CreateChallengeRequest = {
  opponentId: string;
  gameId: string;
  stake: number;
  confirmGuardrail?: boolean;
};
export type CreateChallengeResponse = { matchId: string };
// POST /api/challenges/:id/respond
export type RespondChallengeRequest = { accept: boolean; confirmGuardrail?: boolean };
export type RespondChallengeResponse = { matchId: string; status: 'active' | 'declined' };
// POST /api/challenges/:id/cancel
export type CancelChallengeResponse = { matchId: string; status: 'cancelled' };

export type MatchSeat = {
  userId: string;
  status: PlayerStatus | null; // null while the challenge is pending
  score: number | null; // the opponent's is null until the caller may see it
  startedAt: string | null;
  finishedAt: string | null;
  ratingBefore: number | null;
  ratingAfter: number | null;
};
export type MatchResult = {
  scores: Record<string, number | null>;
  reason: 'score' | 'tiebreak' | 'forfeit' | 'draw';
  pot: number;
  fee: number;
  winnerReceives: number | null;
};
// GET /api/matches/:id
export type MatchView = {
  id: string;
  gameId: string;
  origin: 'challenge' | 'invite' | 'quickmatch';
  playMode: 'async' | 'live';
  status: MatchStatus;
  stake: number;
  rulesVersion: number;
  challengerId: string;
  opponentId: string;
  respondBy: string;
  playBy: string | null;
  winnerId: string | null;
  result: MatchResult | null;
  createdAt: string;
  settledAt: string | null;
  serverNow: string;
  me: MatchSeat & { deadlineAt: string | null };
  opponent: MatchSeat;
};
// POST /api/matches/:id/start (safe to repeat: it never restarts the clock)
export type StartMatchResponse = {
  gameId: string;
  publicConfig: unknown;
  publicState: unknown;
  nextSeq: number;
  score: number;
  serverNow: string;
  startedAt: string;
  deadlineAt: string;
  roundLimitMs: number;
  finished: boolean;
};
// POST /api/matches/:id/action
export type MatchActionRequest = { seq: number; action: unknown };
export type MatchActionResponse = {
  outcome: unknown;
  publicState: unknown;
  score: number;
  finished: boolean;
  matchStatus: MatchStatus;
};
// POST /api/matches/:id/forfeit
export type ForfeitResponse = { matchStatus: MatchStatus };
// POST /api/internal/sweep (pg_cron only, with the sweep secret; never called by the app)
export type SweepResponse = { expired: number; settled: number; voided: number; failed: number };
