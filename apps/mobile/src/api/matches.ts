// DEMO SLICE (demo/mvp). Writes go through the API; reads happen under RLS.
import type { MatchRow } from '@/lib/match-view';
import { supabase } from '@/lib/supabase';

import { apiPost } from './client';
import type {
  CreateChallengeResponse,
  MatchActionResponse,
  RespondChallengeResponse,
  StartMatchResponse,
} from './types';

export const createChallenge = (opponentId: string, stake: number) =>
  apiPost<CreateChallengeResponse>('/challenges', { opponentId, stake });

export const respondChallenge = (matchId: string, accept: boolean) =>
  apiPost<RespondChallengeResponse>(`/challenges/${matchId}/respond`, { accept });

export const startMatch = (matchId: string) =>
  apiPost<StartMatchResponse>(`/matches/${matchId}/start`, {});

/** Sends one tap. The request carries no score: the server counts. */
export const sendTap = (matchId: string) =>
  apiPost<MatchActionResponse>(`/matches/${matchId}/action`, { action: { type: 'tap' } });

const MATCH_COLUMNS =
  'id, game_id, status, challenger_id, opponent_id, stake, winner_id, result, created_at';

export async function fetchMatches(): Promise<MatchRow[]> {
  const { data, error } = await supabase
    .from('matches')
    .select(MATCH_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(30)
    .returns<MatchRow[]>();
  if (error) throw error;
  return data;
}

export async function fetchMatch(id: string): Promise<MatchRow | null> {
  const { data, error } = await supabase
    .from('matches')
    .select(MATCH_COLUMNS)
    .eq('id', id)
    .returns<MatchRow[]>();
  if (error) throw error;
  return data[0] ?? null;
}

/** My coin balance. RLS returns only my own account row. */
export async function fetchBalance(): Promise<number | null> {
  const { data, error } = await supabase
    .from('accounts')
    .select('balance')
    .returns<{ balance: number }[]>();
  if (error) throw error;
  return data[0]?.balance ?? null;
}
