import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useEffect } from 'react';

import { fetchProfilesByIds } from '@/api/friends';
import { fetchMatch, fetchMatchView, fetchMyMatches } from '@/api/matches';
import type { MatchView, PublicProfile } from '@/api/types';
import { useSession } from '@/auth/session-provider';
import { supabase } from '@/lib/supabase';

import { WALLET_BALANCE_KEY, WALLET_HISTORY_KEY } from './use-wallet';

export const MATCHES_KEY = ['matches'] as const;
export const matchKey = (id: string) => ['matches', id] as const;

function useMyId(): string | null {
  const auth = useSession();
  return auth.status === 'signedIn' ? auth.session.user.id : null;
}

/** My matches, newest first. */
export function useMatches(): UseQueryResult<MatchView[]> {
  const myId = useMyId();
  return useQuery({ queryKey: MATCHES_KEY, queryFn: fetchMyMatches, enabled: myId !== null });
}

/** One of my matches, as the database lets me see it. */
export function useMatchView(id: string | null): UseQueryResult<MatchView> {
  const myId = useMyId();
  return useQuery({
    queryKey: matchKey(id ?? ''),
    queryFn: () => fetchMatchView(id as string),
    enabled: myId !== null && id !== null,
    retry: false,
  });
}

/**
 * One of my matches through the API, which first closes a round whose time is up and settles
 * the match if it can. Used by the match and results screens. Its key starts with MATCHES_KEY,
 * so a Realtime change on the match refetches it.
 */
export function useMatch(id: string | null): UseQueryResult<MatchView> {
  const myId = useMyId();
  return useQuery({
    queryKey: [...matchKey(id ?? ''), 'synced'],
    queryFn: () => fetchMatch(id as string),
    enabled: myId !== null && id !== null,
    retry: false,
  });
}

/** Public profiles by id, for showing who a match is against. */
export function useProfiles(ids: string[]): UseQueryResult<Map<string, PublicProfile>> {
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ['profiles', sorted],
    queryFn: () => fetchProfilesByIds(sorted),
    enabled: sorted.length > 0,
    staleTime: 60_000,
  });
}

/** After anything that may have changed a match or moved a stake. */
export function useRefreshMatches(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: MATCHES_KEY }),
      queryClient.invalidateQueries({ queryKey: WALLET_BALANCE_KEY }),
      queryClient.invalidateQueries({ queryKey: WALLET_HISTORY_KEY }),
    ]);
  };
}

/**
 * Follows my matches over Realtime, so a new challenge or a settled match shows up without a
 * refresh. Mounted once, in the tabs layout. Postgres Changes applies the table's SELECT policy,
 * so only matches I am in ever arrive, and a match row never carries a score before it is
 * settled. If the socket is down, Home still refetches on focus.
 */
export function useMatchesSync(): void {
  const myId = useMyId();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!myId) return;
    const channel = supabase
      .channel(`matches:${myId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () => {
        void queryClient.invalidateQueries({ queryKey: MATCHES_KEY });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [myId, queryClient]);
}
