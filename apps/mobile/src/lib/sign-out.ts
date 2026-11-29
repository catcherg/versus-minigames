import { unregisterPushToken } from './push';
import { queryClient } from './query-client';
import { supabase } from './supabase';
import { pendingInvite } from '@/stores/pending-invite-store';

/**
 * Signs out this device only (other phones stay signed in) and drops every cached server
 * response of the old user. Throws, and stays signed in, if the server can't be reached.
 */
export async function signOut(): Promise<void> {
  // First, while still signed in: this phone should stop getting the user's pushes.
  await unregisterPushToken();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
  // An invite this person opened but never answered must not be offered to the next person who
  // signs in on this phone.
  await pendingInvite.clear();
  queryClient.clear();
}
