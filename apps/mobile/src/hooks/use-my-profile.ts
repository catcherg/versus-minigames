import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { fetchProfile } from '@/api/profile';
import type { PublicProfile } from '@/api/types';
import { useSession } from '@/auth/session-provider';

/** One signed-in user at a time: sign-out clears the whole query cache. */
export const MY_PROFILE_KEY = ['profile', 'me'] as const;

/** The signed-in user's profile. `data === null` means they still have to pick a username. */
export function useMyProfile(): UseQueryResult<PublicProfile | null> {
  const auth = useSession();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  return useQuery({
    queryKey: MY_PROFILE_KEY,
    queryFn: () => fetchProfile(userId as string),
    enabled: userId !== null,
    staleTime: Infinity,
  });
}
