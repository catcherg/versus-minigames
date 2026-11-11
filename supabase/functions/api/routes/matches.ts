import { Hono } from 'hono';
import type {
  ForfeitResponse,
  MatchActionResponse,
  MatchView,
  StartMatchResponse,
} from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure } from '../errors.ts';
import { TIMERS } from '../../_shared/game-core.ts';
import { matchIdParam } from '../lib/ids.ts';
import { parsePlayerContext, toMatchView } from '../lib/match-context.ts';
import { afterRoundEnd, loadContext, roundIsOver, rpc, trySettle } from '../lib/match-engine.ts';
import { readJsonObject, requireUser } from '../middleware.ts';

// Clients send inputs only (ROADMAP §3.2). No route here reads a score, a state or a result
// from the request: scores come from game-core running on state this server stored itself.
export function matchesRoutes(deps: AppDeps) {
  return (
    new Hono<ApiEnv>()
      // Sync, then view (plan D4): a round that ended by time is finished and settled here.
      .get('/:id', requireUser(deps), async (c) => {
        const matchId = matchIdParam(c.req.param('id'));
        const userId = c.get('userId');
        const { ctx, game } = await loadContext(deps, matchId, userId);
        if (roundIsOver(ctx, game)) {
          const ended = await rpc(deps, 'finish_round', { p_match_id: matchId, p_user_id: userId });
          if (ended === true) await afterRoundEnd(deps, matchId, userId);
        } else if (ctx.matchStatus === 'active') {
          await trySettle(deps, matchId); // picks up a settle an earlier request could not finish
        }
        const view = await rpc(deps, 'match_view_for', { p_match_id: matchId, p_user_id: userId });
        return c.json<MatchView>(toMatchView(view));
      })
      // Starts the caller's clock, once. Safe to repeat: it returns the round as it stands.
      .post('/:id/start', requireUser(deps), async (c) => {
        const matchId = matchIdParam(c.req.param('id'));
        const userId = c.get('userId');
        const first = await loadContext(deps, matchId, userId);
        if (first.ctx.matchStatus !== 'active') throw new ApiFailure('match_not_active');
        if (first.ctx.playerStatus === 'forfeited') throw new ApiFailure('not_playing');
        const game = first.game;
        let ctx = first.ctx;
        if (ctx.playerStatus === 'waiting') {
          ctx = parsePlayerContext(
            await rpc(deps, 'start_round', {
              p_match_id: matchId,
              p_user_id: userId,
              p_state: game.initialState(ctx.config),
              p_round_ms: game.roundLimitMs + TIMERS.DEADLINE_GRACE_MS,
              p_lead_ms: deps.roundLeadMs,
            }),
          );
        }
        if (!ctx.startedAt || !ctx.deadlineAt) throw new ApiFailure('internal', 'internal error');
        return c.json<StartMatchResponse>({
          gameId: ctx.gameId,
          publicConfig: game.publicConfig(ctx.config),
          publicState: game.publicState(ctx.config, ctx.state),
          nextSeq: ctx.nextSeq,
          score: ctx.score,
          serverNow: ctx.serverNow,
          startedAt: ctx.startedAt,
          deadlineAt: ctx.deadlineAt,
          roundLimitMs: game.roundLimitMs,
          finished: ctx.playerStatus === 'finished',
        });
      })
      .post('/:id/action', requireUser(deps), async (c) => {
        const matchId = matchIdParam(c.req.param('id'));
        const userId = c.get('userId');
        // Only seq and action are read. Any other field in the body (a score, say) is ignored.
        const { seq, action } = await readJsonObject(c);
        if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 0) {
          throw new ApiFailure('bad_request', 'seq must be a whole number');
        }
        const { ctx, game } = await loadContext(deps, matchId, userId);
        if (ctx.matchStatus !== 'active') throw new ApiFailure('match_not_active');
        if (ctx.playerStatus !== 'playing' || ctx.elapsedMs === null) {
          throw new ApiFailure('not_playing');
        }
        if (seq !== ctx.nextSeq) throw new ApiFailure('seq_conflict');
        if (ctx.elapsedMs < 0) throw new ApiFailure('round_not_started');
        if (roundIsOver(ctx, game)) {
          const ended = await rpc(deps, 'finish_round', { p_match_id: matchId, p_user_id: userId });
          if (ended === true) await afterRoundEnd(deps, matchId, userId);
          throw new ApiFailure('round_over');
        }

        // The only clock that counts is the server's: elapsedMs comes from Postgres.
        const time = { elapsedMs: ctx.elapsedMs };
        const check = game.validate(ctx.config, ctx.state, action, time);
        if (!check.ok) throw new ApiFailure('invalid_action', check.message);
        const { state, outcome } = game.apply(ctx.config, ctx.state, action, time);
        const score = game.score(state);
        const finished = game.isFinished(ctx.config, state, time);
        // One call writes the input log row and the player's new state, only if seq is still
        // the next action number and the deadline has not passed.
        await rpc(deps, 'record_action', {
          p_match_id: matchId,
          p_user_id: userId,
          p_seq: seq,
          p_action: action,
          p_outcome: outcome,
          p_elapsed_ms: ctx.elapsedMs,
          p_state: state,
          p_score: score,
          p_finished: finished,
        });
        const matchStatus = finished ? await afterRoundEnd(deps, matchId, userId) : 'active';
        return c.json<MatchActionResponse>({
          outcome,
          publicState: game.publicState(ctx.config, state),
          score,
          finished,
          matchStatus,
        });
      })
      // A forfeit ends the match at once: the other player wins (ADR 0004).
      .post('/:id/forfeit', requireUser(deps), async (c) => {
        const matchId = matchIdParam(c.req.param('id'));
        await rpc(deps, 'forfeit_player', { p_match_id: matchId, p_user_id: c.get('userId') });
        return c.json<ForfeitResponse>({ matchStatus: await trySettle(deps, matchId) });
      })
  );
}
