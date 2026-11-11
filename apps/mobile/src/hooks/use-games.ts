import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { fetchEnabledGames, type GameRow } from '@/api/matches';
import { clientGame } from '@/games/registry';

export const GAMES_KEY = ['games'] as const;

/**
 * The games I can challenge someone to: enabled on the server, known to this build, and not a
 * dev-only game in a production build.
 */
export function useGames(): UseQueryResult<GameRow[]> {
  return useQuery({
    queryKey: GAMES_KEY,
    queryFn: async () => {
      const games = await fetchEnabledGames();
      return games.filter((g) => clientGame(g.id) !== null && (__DEV__ || !g.devOnly));
    },
    staleTime: 5 * 60_000,
  });
}
