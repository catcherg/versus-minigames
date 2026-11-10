import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { searchProfiles } from '@/api/friends';
import type { PublicProfile } from '@/api/types';
import { useSession } from '@/auth/session-provider';
import { normalizeUsername } from '@/lib/username';

export const MIN_SEARCH_LENGTH = 2;
const SEARCH_DELAY_MS = 300;

/** Username-prefix search, run once typing pauses and the query has at least 2 characters. */
export function useUsernameSearch(input: string): UseQueryResult<PublicProfile[]> & {
  /** The normalized query the results belong to ('' while the input is too short). */
  query: string;
} {
  const auth = useSession();
  const myId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const normalized = normalizeUsername(input);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const next = normalized.length >= MIN_SEARCH_LENGTH ? normalized : '';
    const timer = setTimeout(() => setQuery(next), next ? SEARCH_DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [normalized]);

  const result = useQuery({
    queryKey: ['profiles', 'search', query],
    queryFn: () => searchProfiles(query, myId as string),
    enabled: myId !== null && query !== '',
    staleTime: 30_000,
  });
  return { ...result, query };
}
