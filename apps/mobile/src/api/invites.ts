import { apiPost } from './client';
import type { AcceptInviteResponse, CreateInviteResponse } from './types';

/** Creates a single-use invite link that lasts 7 days. */
export function createInvite(): Promise<CreateInviteResponse> {
  return apiPost<CreateInviteResponse>('/invites', {});
}

/** Accepts an invite: the caller and the inviter become friends. */
export function acceptInvite(code: string): Promise<AcceptInviteResponse> {
  return apiPost<AcceptInviteResponse>('/invites/accept', { code });
}
