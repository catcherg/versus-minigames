import { Hono } from 'hono';
import type {
  CancelChallengeResponse,
  CreateChallengeResponse,
  RespondChallengeResponse,
} from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { isValidStake } from '../../_shared/game-core.ts';
import { loadContent } from '../lib/game-content.ts';
import { matchIdParam, readUuid } from '../lib/ids.ts';
import { guardrailFor, notify, requireGame, rpc, usernameOf } from '../lib/match-engine.ts';
import { challengeAccepted, challengeReceived } from '../lib/match-pushes.ts';
import { readJsonObject, requireUser } from '../middleware.ts';

const MAX_GAME_ID_INPUT = 32;
const SEED_BYTES = 16;

type GameRow = { name: string; minStake: number; maxStake: number };

/** The game's row, if the game exists and is enabled. */
async function readEnabledGame(deps: AppDeps, gameId: string): Promise<GameRow> {
  const { data, error } = await deps.admin
    .from('games')
    .select('id, name, enabled, min_stake, max_stake')
    .eq('id', gameId)
    .maybeSingle();
  if (error) throw failureFromDb(error);
  const row = data as {
    name?: unknown;
    enabled?: unknown;
    min_stake?: unknown;
    max_stake?: unknown;
  } | null;
  if (!row || row.enabled !== true) throw new ApiFailure('game_not_available');
  if (
    typeof row.name !== 'string' ||
    typeof row.min_stake !== 'number' ||
    typeof row.max_stake !== 'number'
  ) {
    throw new ApiFailure('internal', 'internal error');
  }
  return { name: row.name, minStake: row.min_stake, maxStake: row.max_stake };
}

function readConfirm(body: Record<string, unknown>): boolean {
  const { confirmGuardrail } = body;
  if (confirmGuardrail !== undefined && typeof confirmGuardrail !== 'boolean') {
    throw new ApiFailure('bad_request', 'confirmGuardrail must be a boolean');
  }
  return confirmGuardrail === true;
}

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

// Every route acts for the caller from the verified token (`userId`), never for an id in the body.
export function challengesRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>()
    .post('/', requireUser(deps), async (c) => {
      const me = c.get('userId');
      const body = await readJsonObject(c);
      const opponentId = readUuid(body.opponentId, 'opponentId');
      const { gameId, stake } = body;
      if (typeof gameId !== 'string' || gameId.length > MAX_GAME_ID_INPUT) {
        throw new ApiFailure('bad_request', 'gameId must be a string');
      }
      if (typeof stake !== 'number') throw new ApiFailure('bad_request', 'stake must be a number');
      const confirmed = readConfirm(body);

      requireGame(deps, gameId);
      const game = await readEnabledGame(deps, gameId);
      if (!isValidStake(stake, game.minStake, game.maxStake)) {
        throw new ApiFailure('invalid_stake');
      }
      // The guardrail (ROADMAP §10.2-B): a cap for mismatched or new players, and an explicit
      // confirmation when the gap is 300 or more.
      const guardrail = await guardrailFor(deps, gameId, [me, opponentId], game);
      if (stake > guardrail.maxStake) throw new ApiFailure('stake_over_limit');
      if (guardrail.needsConfirmation && !confirmed) {
        throw new ApiFailure('guardrail_confirmation_required');
      }

      // One call: checks the friendship, creates the match and locks the challenger's stake.
      const matchId = await rpc(deps, 'create_challenge', {
        p_challenger: me,
        p_opponent: opponentId,
        p_game_id: gameId,
        p_stake: stake,
      });
      if (typeof matchId !== 'string') throw new ApiFailure('internal', 'internal error');

      const username = await usernameOf(deps, me);
      if (username) {
        await notify(
          deps,
          [opponentId],
          challengeReceived({ matchId, stake }, username, game.name),
        );
      }
      return c.json<CreateChallengeResponse>({ matchId });
    })
    .post('/:id/respond', requireUser(deps), async (c) => {
      const me = c.get('userId');
      const matchId = matchIdParam(c.req.param('id'));
      const body = await readJsonObject(c);
      if (typeof body.accept !== 'boolean') {
        throw new ApiFailure('bad_request', 'accept must be a boolean');
      }
      const confirmed = readConfirm(body);

      if (!body.accept) {
        await rpc(deps, 'respond_challenge', {
          p_match_id: matchId,
          p_user_id: me,
          p_accept: false,
        });
        return c.json<RespondChallengeResponse>({ matchId, status: 'declined' });
      }

      const found = await deps.admin
        .from('matches')
        .select('game_id, challenger_id, opponent_id')
        .eq('id', matchId)
        .maybeSingle();
      if (found.error) throw failureFromDb(found.error);
      const match = found.data as {
        game_id: string;
        challenger_id: string;
        opponent_id: string;
      } | null;
      if (!match || (me !== match.challenger_id && me !== match.opponent_id)) {
        throw new ApiFailure('match_not_found');
      }
      if (me !== match.opponent_id) throw new ApiFailure('not_recipient');

      const entry = requireGame(deps, match.game_id);
      const game = await readEnabledGame(deps, match.game_id);
      // The person at risk is often the one being challenged, so they confirm too. The cap is
      // not checked again: the stake was valid when it was locked (plan D10).
      const guardrail = await guardrailFor(deps, match.game_id, [match.challenger_id, me], game);
      if (guardrail.needsConfirmation && !confirmed) {
        throw new ApiFailure('guardrail_confirmation_required');
      }

      // One seed, one piece of content and one config per match, for both players (§3.3).
      const seed = toHex(deps.randomBytes(SEED_BYTES));
      const config = entry.module.createConfig(seed, await loadContent(deps, match.game_id, seed));
      // One call: locks the opponent's stake, stores seed and config, makes the match active.
      const status = await rpc(deps, 'respond_challenge', {
        p_match_id: matchId,
        p_user_id: me,
        p_accept: true,
        p_seed: seed,
        p_config: config,
      });
      if (status !== 'active') throw new ApiFailure('internal', 'internal error');

      const username = await usernameOf(deps, me);
      if (username) {
        await notify(deps, [match.challenger_id], challengeAccepted(matchId, username));
      }
      return c.json<RespondChallengeResponse>({ matchId, status: 'active' });
    })
    .post('/:id/cancel', requireUser(deps), async (c) => {
      const matchId = matchIdParam(c.req.param('id'));
      await rpc(deps, 'cancel_challenge', { p_match_id: matchId, p_user_id: c.get('userId') });
      return c.json<CancelChallengeResponse>({ matchId, status: 'cancelled' });
    });
}
