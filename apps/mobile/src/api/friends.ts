import { escapeLikePrefix, type FriendshipRow } from '@/lib/friendships';
import { supabase } from '@/lib/supabase';

import { apiPost } from './client';
import { PROFILE_COLUMNS, type ProfileRow, toPublicProfile } from './profile';
import type {
  FriendRemoveResponse,
  FriendRequestResponse,
  FriendRespondResponse,
  PublicProfile,
} from './types';

const SEARCH_LIMIT = 20;

// Writes: always through the API. The app has no write access to `friendships`.

export function requestFriend(username: string): Promise<FriendRequestResponse> {
  return apiPost<FriendRequestResponse>('/friends/request', { username });
}

export function respondFriend(userId: string, accept: boolean): Promise<FriendRespondResponse> {
  return apiPost<FriendRespondResponse>('/friends/respond', { userId, accept });
}

/** Removes a friend, or withdraws a request I sent. */
export function removeFriend(userId: string): Promise<FriendRemoveResponse> {
  return apiPost<FriendRemoveResponse>('/friends/remove', { userId });
}

// Reads: directly under RLS, which only returns rows the signed-in user is part of.

export async function fetchFriendships(): Promise<FriendshipRow[]> {
  const { data, error } = await supabase
    .from('friendships')
    .select('user_a, user_b, requested_by, status, created_at, accepted_at')
    .returns<FriendshipRow[]>();
  if (error) throw error;
  return data;
}

export async function fetchProfilesByIds(ids: string[]): Promise<Map<string, PublicProfile>> {
  const profiles = new Map<string, PublicProfile>();
  if (ids.length === 0) return profiles;
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .in('id', ids)
    .returns<ProfileRow[]>();
  if (error) throw error;
  for (const row of data) profiles.set(row.id, toPublicProfile(row));
  return profiles;
}

/** Usernames that start with `query` (already lower-cased), without the caller. */
export async function searchProfiles(query: string, myId: string): Promise<PublicProfile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .like('username', `${escapeLikePrefix(query)}%`)
    .neq('id', myId)
    .order('username')
    .limit(SEARCH_LIMIT)
    .returns<ProfileRow[]>();
  if (error) throw error;
  return data.map(toPublicProfile);
}
