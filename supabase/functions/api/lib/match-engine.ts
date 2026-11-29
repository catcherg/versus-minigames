// What every match route (and the sweep, task 3.6) shares: loading a player's context, deciding
// whether a round is over, and settling a match. The rules come from game-core; the database
// functions write the result in one transaction and refuse a call the stored rows do not allow.
import type { MatchStatus } from '../contract.ts';
import type { AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import {
  type AnyGameModule,
  decideSettlement,
  ELO,
  type GameEntry,
  getGame,
  type Guardrail,
  type Rated,
  rateMatch,
  stakeGuardrail,
} from '../../_shared/game-core.ts';
import type { PushNotification } from '../../_shared/push.ts';
import {
  parsePlayerContext,
  parseSettleContext,
  type PlayerContext,
  type SettleSeat,
} from './match-context.ts';
import { matchSettled, opponentFinished } from './match-pushes.ts';

const internal = () => new ApiFailure('internal', 'internal error');
const MAX_SETTLE_ATTEMPTS = 3;

/** Calls a SQL function with the service-role client. A database error becomes an ApiFailure. */
export async function rpc(
  deps: AppDeps,
  fn: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const { data, error } = await deps.admin.rpc(fn, args);
  if (error) throw failureFromDb(error);
  return data;
}

/** Best effort: a failed push never fails the request that caused it. */
export async function notify(
  deps: AppDeps,
  userIds: string[],
  notification: PushNotification,
): Promise<void> {
  try {
    await deps.push.notifyUsers(userIds, notification);
  } catch {
    console.error('matches: push failed');
  }
}

/** A user's username for a push text, or null. Never throws. */
export async function usernameOf(deps: AppDeps, userId: string): Promise<string | null> {
  try {
    const { data } = await deps.admin
      .from('profiles')
      .select('username')
      .eq('id', userId)
      .maybeSingle();
    const username = (data as { username?: unknown } | null)?.username;
    return typeof username === 'string' ? username : null;
  } catch {
    return null;
  }
}

/** The game the server can run for this id, or 409 game_not_available. */
export function requireGame(deps: AppDeps, gameId: string): GameEntry {
  const entry = getGame(deps.games, gameId);
  if (!entry) throw new ApiFailure('game_not_available');
  return entry;
}

export async function loadContext(
  deps: AppDeps,
  matchId: string,
  userId: string,
): Promise<{ ctx: PlayerContext; game: AnyGameModule }> {
  const ctx = parsePlayerContext(
    await rpc(deps, 'match_player_context', { p_match_id: matchId, p_user_id: userId }),
  );
  return { ctx, game: requireGame(deps, ctx.gameId).module };
}

/** True when the caller's round is over by the server's clock but not yet marked finished. */
export function roundIsOver(ctx: PlayerContext, game: AnyGameModule): boolean {
  if (ctx.matchStatus !== 'active' || ctx.playerStatus !== 'playing' || ctx.elapsedMs === null) {
    return false;
  }
  if (ctx.pastDeadline) return true;
  return ctx.elapsedMs >= 0 && game.isFinished(ctx.config, ctx.state, { elapsedMs: ctx.elapsedMs });
}

/**
 * The two players' ratings in one game, in the order asked for. A player with no rating row
 * yet starts at ELO.INITIAL with no rated games.
 */
export async function readRatings(
  deps: AppDeps,
  gameId: string,
  userIds: [string, string],
): Promise<[Rated, Rated]> {
  const { data, error } = await deps.admin
    .from('ratings')
    .select('user_id, rating, rated_games')
    .eq('game_id', gameId)
    .in('user_id', userIds);
  if (error) throw failureFromDb(error);
  const rows = (data ?? []) as { user_id: unknown; rating: unknown; rated_games: unknown }[];
  const of = (userId: string): Rated => {
    const row = rows.find((r) => r.user_id === userId);
    if (!row) return { rating: ELO.INITIAL, ratedGames: 0 };
    if (!Number.isInteger(row.rating) || !Number.isInteger(row.rated_games)) throw internal();
    return { rating: row.rating as number, ratedGames: row.rated_games as number };
  };
  return [of(userIds[0]), of(userIds[1])];
}

/**
 * The stake guardrail for two players (ROADMAP §10.2-B): the cap, and whether the gap needs an
 * explicit confirmation. It reports limits only and never suggests a stake.
 */
export async function guardrailFor(
  deps: AppDeps,
  gameId: string,
  userIds: [string, string],
  range: { minStake: number; maxStake: number },
): Promise<Guardrail> {
  const [a, b] = await readRatings(deps, gameId, userIds);
  return stakeGuardrail({ a, b, ...range });
}

type SettleOutcome = {
  status: MatchStatus;
  /** Set while the match is still waiting on a player. */
  seats?: { challenger: SettleSeat; opponent: SettleSeat };
};

async function settleNow(deps: AppDeps, matchId: string): Promise<SettleOutcome> {
  for (let attempt = 0; attempt < MAX_SETTLE_ATTEMPTS; attempt++) {
    const ctx = parseSettleContext(await rpc(deps, 'settle_context', { p_match_id: matchId }));
    if (ctx.status !== 'active') return { status: ctx.status };
    const entry = getGame(deps.games, ctx.gameId);
    const { challenger: a, opponent: b } = ctx;
    if (!entry || !a || !b) throw internal();

    const decision = decideSettlement(
      entry.module,
      { status: a.status, state: a.state },
      { status: b.status, state: b.state },
    );
    if (decision.kind === 'wait')
      return { status: 'active', seats: { challenger: a, opponent: b } };

    const everyone = [a.userId, b.userId];
    if (decision.kind === 'void') {
      const closed = await rpc(deps, 'refund_match', { p_match_id: matchId, p_new_status: 'void' });
      // Only the call that closed the match sends the push; a concurrent call gets false.
      if (closed === true) await notify(deps, everyone, matchSettled(matchId));
      return { status: 'void' };
    }

    const outcome = decision.kind === 'draw' ? 'draw' : decision.winner;
    const winnerId = outcome === 'draw' ? null : outcome === 'a' ? a.userId : b.userId;
    const rated = entry.rated
      ? rateMatch(
          { rating: a.rating, ratedGames: a.ratedGames },
          { rating: b.rating, ratedGames: b.ratedGames },
          outcome,
        )
      : null;
    const settled = await deps.admin.rpc('settle_match', {
      p_match_id: matchId,
      p_winner_id: winnerId,
      p_result: { scores: { [a.userId]: a.score, [b.userId]: b.score }, reason: decision.reason },
      p_ratings: rated && [
        { user_id: a.userId, ...rated.a },
        { user_id: b.userId, ...rated.b },
      ],
    });
    // Another of this player's matches changed their rating since we read it: read again.
    if (settled.error?.code === 'P0001' && settled.error.message === 'rating_stale') continue;
    if (settled.error) throw failureFromDb(settled.error);
    if (settled.data === true) await notify(deps, everyone, matchSettled(matchId));
    return { status: 'settled' };
  }
  throw internal();
}

/**
 * Settles the match if the rules allow it now. Returns the match status afterwards. Safe to call
 * at any time and from several requests at once: settle_match and refund_match pay at most once.
 */
export async function trySettle(deps: AppDeps, matchId: string): Promise<MatchStatus> {
  return (await settleNow(deps, matchId)).status;
}

/** After a round ended: settle if possible, otherwise tell the other player it is their turn. */
export async function afterRoundEnd(
  deps: AppDeps,
  matchId: string,
  userId: string,
): Promise<MatchStatus> {
  const { status, seats } = await settleNow(deps, matchId);
  if (status === 'active' && seats) {
    const other = seats.challenger.userId === userId ? seats.opponent : seats.challenger;
    if (other.status === 'waiting' || other.status === 'playing') {
      const username = await usernameOf(deps, userId);
      if (username) await notify(deps, [other.userId], opponentFinished(matchId, username));
    }
  }
  return status;
}
