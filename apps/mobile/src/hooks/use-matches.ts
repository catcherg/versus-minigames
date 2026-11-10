// DEMO SLICE (demo/mvp). No Realtime in the lean local stack, so these poll.
import { useQuery } from '@tanstack/react-query';

import { fetchProfilesByIds } from '@/api/friends';
import { fetchBalance, fetchMatch, fetchMatches } from '@/api/matches';
import { useSession } from '@/auth/session-provider';
import { otherPlayer } from '@/lib/match-view';

export const BALANCE_KEY = ['wallet', 'balance'] as const;
export const MATCHES_KEY = ['matches'] as const;
const POLL_MS = 2_000;

export function useMyId(): string | null {
  const auth = useSession();
  return auth.status === 'signedIn' ? auth.session.user.id : null;
}

export function useBalance() {
  const myId = useMyId();
  return useQuery({
    queryKey: BALANCE_KEY,
    queryFn: fetchBalance,
    enabled: myId !== null,
    refetchInterval: POLL_MS,
  });
}

/** My matches, newest first, with the other player's profile. */
export function useMatches() {
  const myId = useMyId();
  return useQuery({
    queryKey: MATCHES_KEY,
    queryFn: async () => {
      const matches = await fetchMatches();
      const names = await fetchProfilesByIds([
        ...new Set(matches.map((m) => otherPlayer(m, myId as string))),
      ]);
      return matches.map((m) => ({ match: m, other: names.get(otherPlayer(m, myId as string)) }));
    },
    enabled: myId !== null,
    refetchInterval: POLL_MS,
  });
}

export function useMatch(id: string) {
  return useQuery({
    queryKey: ['match', id],
    queryFn: () => fetchMatch(id),
    // Keep asking until the server has settled the match.
    refetchInterval: (query) => (query.state.data?.status === 'settled' ? false : 1_500),
  });
}
