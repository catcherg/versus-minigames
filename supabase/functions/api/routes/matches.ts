// DEMO SLICE (demo/mvp branch): the smallest challenge → play → settle loop, for dev_tap only.
// Built without a phase plan or review; Phase 3 (tasks 3.3–3.6) replaces it.
//
// Clients send inputs only. Every score comes from game-core running here, and every coin
// movement happens inside one SQL function (0003_matches.sql).
import { Hono } from 'hono';
import type {
  CreateChallengeResponse,
  MatchActionResponse,
  RespondChallengeResponse,
  StartMatchResponse,
} from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { readJsonObject, requireUser } from '../middleware.ts';
import {
  decideWinner,
  devTap,
  type DevTapAction,
  type DevTapState,
} from '../../_shared/game-core.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Two of a player's own taps can race for the same seq; the loser reloads and tries again. */
const MAX_ATTEMPTS = 8;

const internal = () => new ApiFailure('internal', 'internal error');

function matchIdOf(raw: string): string {
  if (!UUID.test(raw)) throw new ApiFailure('match_not_found');
  return raw;
}

type PlayerContext = {
  gameId: string;
  matchStatus: string;
  playerStatus: string | null;
  state: DevTapState;
  nextSeq: number;
  elapsedMs: number;
  startedAtMs: number;
  deadlineAtMs: number;
  serverNowMs: number;
};

function toState(value: unknown): DevTapState {
  const s = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  return {
    taps: typeof s.taps === 'number' ? s.taps : 0,
    lastTapMs: typeof s.lastTapMs === 'number' ? s.lastTapMs : null,
  };
}

function toContext(data: unknown): PlayerContext {
  if (typeof data !== 'object' || data === null) throw internal();
  const d = data as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  if (typeof d.game_id !== 'string' || typeof d.match_status !== 'string') throw internal();
  return {
    gameId: d.game_id,
    matchStatus: d.match_status,
    playerStatus: typeof d.player_status === 'string' ? d.player_status : null,
    state: toState(d.state),
    nextSeq: num(d.next_seq),
    elapsedMs: num(d.elapsed_ms),
    startedAtMs: num(d.started_at_ms),
    deadlineAtMs: num(d.deadline_at_ms),
    serverNowMs: num(d.server_now_ms),
  };
}

/** Settles the match if both players have finished. True when the match is settled afterwards. */
async function settleIfDone(deps: AppDeps, matchId: string): Promise<boolean> {
  const match = await deps.admin
    .from('matches')
    .select('status, challenger_id, opponent_id')
    .eq('id', matchId)
    .single();
  if (match.error) throw internal();
  if (match.data.status !== 'active') return match.data.status === 'settled';

  const players = await deps.admin
    .from('match_players')
    .select('user_id, status, state')
    .eq('match_id', matchId);
  if (players.error) throw internal();
  const a = players.data.find((p) => p.user_id === match.data.challenger_id);
  const b = players.data.find((p) => p.user_id === match.data.opponent_id);
  if (!a || !b || a.status !== 'finished' || b.status !== 'finished') return false;

  // The winner is decided here by game-core, from the states the server itself computed.
  const [stateA, stateB] = [toState(a.state), toState(b.state)];
  const outcome = decideWinner(devTap, stateA, stateB);
  const winnerId = outcome === 'a' ? a.user_id : outcome === 'b' ? b.user_id : null;
  const { error } = await deps.admin.rpc('settle_match', {
    p_match_id: matchId,
    p_winner_id: winnerId,
    p_result: {
      scores: { [a.user_id]: devTap.score(stateA), [b.user_id]: devTap.score(stateB) },
    },
  });
  if (error) throw failureFromDb(error);
  return true;
}

export function challengesRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>()
    .post('/', requireUser(deps), async (c) => {
      const { opponentId, stake, gameId } = await readJsonObject(c);
      if (typeof opponentId !== 'string' || !UUID.test(opponentId)) {
        throw new ApiFailure('bad_request', 'opponentId must be a UUID');
      }
      if (typeof stake !== 'number' || !Number.isInteger(stake)) {
        throw new ApiFailure('bad_request', 'stake must be a whole number');
      }
      if (gameId !== undefined && typeof gameId !== 'string') {
        throw new ApiFailure('bad_request', 'gameId must be a string');
      }
      // Friendship, stake range and step, balance and the stake lock are all checked in SQL.
      const { data, error } = await deps.admin.rpc('create_challenge', {
        p_challenger: c.get('userId'),
        p_opponent: opponentId,
        p_game_id: gameId ?? 'dev_tap',
        p_stake: stake,
      });
      if (error) throw failureFromDb(error);
      if (typeof data !== 'string') throw internal();
      return c.json<CreateChallengeResponse>({ matchId: data });
    })
    .post('/:id/respond', requireUser(deps), async (c) => {
      const matchId = matchIdOf(c.req.param('id'));
      const { accept } = await readJsonObject(c);
      if (typeof accept !== 'boolean') {
        throw new ApiFailure('bad_request', 'accept must be a boolean');
      }
      const { data, error } = await deps.admin.rpc('respond_challenge', {
        p_match_id: matchId,
        p_user_id: c.get('userId'),
        p_accept: accept,
      });
      if (error) throw failureFromDb(error);
      if (data !== 'active' && data !== 'declined') throw internal();
      return c.json<RespondChallengeResponse>({ matchId, status: data });
    });
}

export function matchesRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>()
    .post('/:id/start', requireUser(deps), async (c) => {
      const matchId = matchIdOf(c.req.param('id'));
      const config = devTap.createConfig('', null);
      const { data, error } = await deps.admin.rpc('start_match', {
        p_match_id: matchId,
        p_user_id: c.get('userId'),
        p_round_limit_ms: devTap.roundLimitMs,
        p_state: devTap.initialState(config),
      });
      if (error) throw failureFromDb(error);
      const ctx = toContext(data);
      if (ctx.gameId !== 'dev_tap') throw new ApiFailure('game_not_available');
      return c.json<StartMatchResponse>({
        gameId: 'dev_tap',
        roundLimitMs: devTap.roundLimitMs,
        serverNowMs: ctx.serverNowMs,
        startedAtMs: ctx.startedAtMs,
        deadlineAtMs: ctx.deadlineAtMs,
        finished: ctx.playerStatus === 'finished',
      });
    })
    .post('/:id/action', requireUser(deps), async (c) => {
      const matchId = matchIdOf(c.req.param('id'));
      const userId = c.get('userId');
      const { action } = await readJsonObject(c);
      const config = devTap.createConfig('', null);

      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const loaded = await deps.admin.rpc('match_player_context', {
          p_match_id: matchId,
          p_user_id: userId,
        });
        if (loaded.error) throw failureFromDb(loaded.error);
        const ctx = toContext(loaded.data);
        if (ctx.gameId !== 'dev_tap') throw new ApiFailure('game_not_available');

        if (ctx.playerStatus === 'finished') {
          return c.json<MatchActionResponse>({
            outcome: null,
            score: devTap.score(ctx.state),
            finished: true,
            settled: await settleIfDone(deps, matchId),
          });
        }
        if (ctx.matchStatus !== 'active') throw new ApiFailure('match_not_active');
        if (ctx.playerStatus !== 'playing') throw new ApiFailure('not_playing');

        // The only clock that counts is the server's (elapsed_ms comes from Postgres).
        const time = { elapsedMs: ctx.elapsedMs };
        const over = devTap.isFinished(config, ctx.state, time);
        let next = ctx.state;
        let outcome: MatchActionResponse['outcome'] = null;
        if (!over) {
          const check = devTap.validate(config, ctx.state, action as DevTapAction, time);
          if (!check.ok) throw new ApiFailure('invalid_action', check.message);
          ({ state: next, outcome } = devTap.apply(config, ctx.state, { type: 'tap' }, time));
        }
        const saved = await deps.admin.rpc('apply_action', {
          p_match_id: matchId,
          p_user_id: userId,
          p_expected_seq: ctx.nextSeq,
          p_state: next,
          p_score: devTap.score(next),
          p_finished: over,
        });
        if (saved.error) throw failureFromDb(saved.error);
        if (saved.data !== true) continue; // lost a race with another of this player's actions
        return c.json<MatchActionResponse>({
          outcome,
          score: devTap.score(next),
          finished: over,
          settled: over ? await settleIfDone(deps, matchId) : false,
        });
      }
      throw internal();
    });
}
