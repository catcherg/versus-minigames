import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { ELO, type Rated } from '@versus/game-core';

import { fetchRatings } from '@/api/matches';

/**
 * Two players' ratings in one game, in the order asked for. A player with no rated game yet
 * starts at ELO.INITIAL with 0 games, the same default the server uses.
 */
export function useRatings(
  gameId: string | null,
  userIds: readonly [string, string] | null,
): UseQueryResult<[Rated, Rated]> {
  return useQuery({
    queryKey: ['ratings', gameId, userIds?.[0], userIds?.[1]],
    enabled: gameId !== null && userIds !== null,
    queryFn: async (): Promise<[Rated, Rated]> => {
      const ids = userIds as readonly [string, string];
      const rows = await fetchRatings(gameId as string, [...ids]);
      const of = (id: string): Rated => {
        const row = rows.find((r) => r.userId === id);
        return row
          ? { rating: row.rating, ratedGames: row.ratedGames }
          : { rating: ELO.INITIAL, ratedGames: 0 };
      };
      return [of(ids[0]), of(ids[1])];
    },
  });
}
