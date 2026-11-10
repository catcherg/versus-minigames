import { queryClient } from './query-client';
import { supabase } from './supabase';

/**
 * Signs out this device only (other phones stay signed in) and drops every cached server
 * response of the old user. Throws, and stays signed in, if the server can't be reached.
 */
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
  queryClient.clear();
}
