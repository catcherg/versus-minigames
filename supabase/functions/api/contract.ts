// HTTP contract of the `api` Edge Function. Types only: the app re-exports this file as types,
// so it must never contain runtime code or imports.

export type ApiErrorCode =
  | 'bad_request' // 400: body is not a JSON object, or a field has the wrong type
  | 'unauthorized' // 401: missing or invalid access token
  | 'profile_required' // 403: caller has not claimed a profile yet
  | 'not_recipient' // 403: only the person who received a request can answer it
  | 'not_found' // 404: unknown route
  | 'user_not_found' // 404
  | 'request_not_found' // 404
  | 'invite_not_found' // 404
  | 'username_taken' // 409
  | 'profile_exists' // 409: caller already claimed a different username
  | 'already_friends' // 409
  | 'invite_used' // 409
  | 'refill_not_needed' // 409: balance is at or above the refill threshold
  | 'refill_cooldown' // 409: a refill was claimed less than 24 h ago
  | 'rules_version_mismatch' // 409: the app showed another rules version than the server's
  | 'invite_expired' // 410
  | 'payload_too_large' // 413: body over 4,096 bytes (LIMITS.MAX_ACTION_BYTES)
  | 'invalid_username' // 422
  | 'invalid_display_name' // 422
  | 'self_request' // 422
  | 'own_invite' // 422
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
