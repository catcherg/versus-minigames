import { toMatchView } from '@/lib/match-view';
import { supabase } from '@/lib/supabase';

import { apiGet, apiPost } from './client';
import type {
  CancelChallengeResponse,
  CreateChallengeRequest,
  CreateChallengeResponse,
  ForfeitResponse,
  MatchActionResponse,
  MatchView,
  RespondChallengeRequest,
  RespondChallengeResponse,
  StartMatchResponse,
} from './types';

const LIST_LIMIT = 50;

// Reads: the two database functions that answer only for the signed-in user. They hide the
// opponent's score until I have played and never return game state (ROADMAP §3.10, §3.11).

/** My newest matches, newest first. */
export async function fetchMyMatches(): Promise<MatchView[]> {
  const { data, error } = await supabase.rpc('get_my_match_views', { p_limit: LIST_LIMIT });
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error('unexpected match list');
  return data.flatMap((row) => {
    const view = toMatchView(row);
    return view ? [view] : [];
  });
}

/** One of my matches. Throws when it does not exist or I am not in it. */
export async function fetchMatchView(matchId: string): Promise<MatchView> {
  const { data, error } = await supabase.rpc('get_match_view', { p_match_id: matchId });
  if (error) throw error;
  const view = toMatchView(data);
  if (!view) throw new Error('unexpected match view');
  return view;
}

export type GameRow = {
  id: string;
  name: string;
  devOnly: boolean;
  minStake: number;
  maxStake: number;
};

/** The games that are switched on. */
export async function fetchEnabledGames(): Promise<GameRow[]> {
  const { data, error } = await supabase
    .from('games')
    .select('id, name, dev_only, min_stake, max_stake')
    .eq('enabled', true)
    .order('name')
    .returns<
      { id: string; name: string; dev_only: boolean; min_stake: number; max_stake: number }[]
    >();
  if (error) throw error;
  return data.map((g) => ({
    id: g.id,
    name: g.name,
    devOnly: g.dev_only,
    minStake: g.min_stake,
    maxStake: g.max_stake,
  }));
}

export type RatingRow = { userId: string; rating: number; ratedGames: number };

/** Ratings for one game. A player with no rated game yet has no row. */
export async function fetchRatings(gameId: string, userIds: string[]): Promise<RatingRow[]> {
  if (userIds.length === 0) return [];
  const { data, error } = await supabase
    .from('ratings')
    .select('user_id, rating, rated_games')
    .eq('game_id', gameId)
    .in('user_id', userIds)
    .returns<{ user_id: string; rating: number; rated_games: number }[]>();
  if (error) throw error;
  return data.map((r) => ({ userId: r.user_id, rating: r.rating, ratedGames: r.rated_games }));
}

// Writes: always through the API. The app has no write access to any match table, and no
// request carries a score.

export function createChallenge(body: CreateChallengeRequest): Promise<CreateChallengeResponse> {
  return apiPost<CreateChallengeResponse>('/challenges', body);
}

export function respondChallenge(
  matchId: string,
  body: RespondChallengeRequest,
): Promise<RespondChallengeResponse> {
  return apiPost<RespondChallengeResponse>(`/challenges/${matchId}/respond`, body);
}

export function cancelChallenge(matchId: string): Promise<CancelChallengeResponse> {
  return apiPost<CancelChallengeResponse>(`/challenges/${matchId}/cancel`, {});
}

// Playing a match. The app sends inputs only; every score in these answers was computed by the
// server (ROADMAP §3.2).

/**
 * The match through the API: the server first closes my round if its time is up and settles
 * the match if it can, then returns the view.
 */
export function fetchMatch(matchId: string): Promise<MatchView> {
  return apiGet<MatchView>(`/matches/${matchId}`);
}

/** Starts my round, once. Safe to repeat: a second call returns the round as it stands. */
export function startMatch(matchId: string): Promise<StartMatchResponse> {
  return apiPost<StartMatchResponse>(`/matches/${matchId}/start`, {});
}

/** Sends one input. `seq` must be the next action number. */
export function sendAction(
  matchId: string,
  seq: number,
  action: unknown,
): Promise<MatchActionResponse> {
  return apiPost<MatchActionResponse>(`/matches/${matchId}/action`, { seq, action });
}

export function forfeitMatch(matchId: string): Promise<ForfeitResponse> {
  return apiPost<ForfeitResponse>(`/matches/${matchId}/forfeit`, {});
}
