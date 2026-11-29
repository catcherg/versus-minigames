import { supabase } from '@/lib/supabase';

import { apiPost } from './client';
import type { ClaimProfileRequest, ClaimProfileResponse, PublicProfile } from './types';

export const PROFILE_COLUMNS = 'id, username, display_name, avatar_url';
export type ProfileRow = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
};

export function toPublicProfile(row: ProfileRow): PublicProfile {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
  };
}

/** Creates the caller's profile through the API (the only way to get a username). */
export async function claimProfile(req: ClaimProfileRequest): Promise<PublicProfile> {
  const res = await apiPost<ClaimProfileResponse>('/profile/claim', req);
  return res.profile;
}

/** Reads a profile under RLS. Null means that user has not claimed a username yet. */
export async function fetchProfile(userId: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle<ProfileRow>();
  if (error) throw error;
  return data ? toPublicProfile(data) : null;
}

/** For the onboarding form only: the server decides for real when the profile is claimed. */
export async function isUsernameTaken(username: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

/** RLS lets a user change only their own display_name and avatar_url. */
export async function updateDisplayName(
  userId: string,
  displayName: string,
): Promise<PublicProfile> {
  const { data, error } = await supabase
    .from('profiles')
    .update({ display_name: displayName })
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single<ProfileRow>();
  if (error) throw error;
  return toPublicProfile(data);
}
