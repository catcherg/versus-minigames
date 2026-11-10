import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { fetchFriendships, fetchProfilesByIds } from '@/api/friends';
import type { PublicProfile } from '@/api/types';
import { useSession } from '@/auth/session-provider';
import { classifyFriendships } from '@/lib/friendships';

export const FRIENDS_KEY = ['friends'] as const;

export type FriendLists = {
  incoming: PublicProfile[];
  outgoing: PublicProfile[];
  friends: PublicProfile[];
};

async function loadFriendLists(myId: string): Promise<FriendLists> {
  const ids = classifyFriendships(await fetchFriendships(), myId);
  const profiles = await fetchProfilesByIds([...ids.incoming, ...ids.outgoing, ...ids.friends]);
  const toProfiles = (list: string[]) =>
    list.flatMap((id) => {
      const profile = profiles.get(id);
      return profile ? [profile] : [];
    });
  return {
    incoming: toProfiles(ids.incoming),
    outgoing: toProfiles(ids.outgoing),
    friends: toProfiles(ids.friends),
  };
}

/** My requests and friends. No Realtime in Phase 1: the Friends tab refetches on focus. */
export function useFriends(): UseQueryResult<FriendLists> {
  const auth = useSession();
  const myId = auth.status === 'signedIn' ? auth.session.user.id : null;
  return useQuery({
    queryKey: FRIENDS_KEY,
    queryFn: () => loadFriendLists(myId as string),
    enabled: myId !== null,
  });
}
