// Pure module: no React Native or Expo imports, so Vitest can run it in Node.
// How the app reads a match: the view the database returns, which Home section it belongs in,
// and how it ended. The server decides every outcome and every coin; nothing here computes one.
import type {
  ApiErrorCode,
  MatchResult,
  MatchSeat,
  MatchStatus,
  MatchView,
  PlayerStatus,
} from '@/api/types';
import { ECONOMY } from '@versus/game-core';

const MATCH_STATUSES: readonly MatchStatus[] = [
  'pending',
  'declined',
  'cancelled',
  'expired',
  'active',
  'settled',
  'void',
];
const PLAYER_STATUSES: readonly PlayerStatus[] = ['waiting', 'playing', 'finished', 'forfeited'];
const ORIGINS: readonly MatchView['origin'][] = ['challenge', 'invite', 'quickmatch'];
const PLAY_MODES: readonly MatchView['playMode'][] = ['async', 'live'];
const REASONS: readonly MatchResult['reason'][] = ['score', 'tiebreak', 'forfeit', 'draw'];

class Malformed extends Error {}
type Row = Record<string, unknown>;

function row(value: unknown): Row {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Malformed();
  return value as Row;
}
function str(value: unknown): string {
  if (typeof value !== 'string') throw new Malformed();
  return value;
}
const strOrNull = (value: unknown) => (value === null || value === undefined ? null : str(value));
function int(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) throw new Malformed();
  return value;
}
const intOrNull = (value: unknown) => (value === null || value === undefined ? null : int(value));
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  const found = allowed.find((a) => a === value);
  if (!found) throw new Malformed();
  return found;
}

function seat(value: unknown): MatchSeat {
  const r = row(value);
  return {
    userId: str(r.user_id),
    status: r.status === null || r.status === undefined ? null : oneOf(r.status, PLAYER_STATUSES),
    score: intOrNull(r.score),
    startedAt: strOrNull(r.started_at),
    finishedAt: strOrNull(r.finished_at),
    ratingBefore: intOrNull(r.rating_before),
    ratingAfter: intOrNull(r.rating_after),
  };
}

function result(value: unknown): MatchResult | null {
  if (value === null || value === undefined) return null;
  const r = row(value);
  const scores: Record<string, number | null> = {};
  for (const [userId, score] of Object.entries(row(r.scores ?? {})))
    scores[userId] = intOrNull(score);
  return {
    scores,
    reason: oneOf(r.reason, REASONS),
    pot: int(r.pot),
    fee: int(r.fee),
    winnerReceives: intOrNull(r.winner_receives),
  };
}

/**
 * The snake_case view from get_match_view() / get_my_match_views() as the contract's MatchView,
 * or null when it is not one. Only known fields are copied.
 */
export function toMatchView(data: unknown): MatchView | null {
  try {
    const r = row(data);
    const me = row(r.me);
    return {
      id: str(r.id),
      gameId: str(r.game_id),
      origin: oneOf(r.origin, ORIGINS),
      playMode: oneOf(r.play_mode, PLAY_MODES),
      status: oneOf(r.status, MATCH_STATUSES),
      stake: int(r.stake),
      rulesVersion: int(r.rules_version),
      challengerId: str(r.challenger_id),
      opponentId: str(r.opponent_id),
      respondBy: str(r.respond_by),
      playBy: strOrNull(r.play_by),
      winnerId: strOrNull(r.winner_id),
      result: result(r.result),
      createdAt: str(r.created_at),
      settledAt: strOrNull(r.settled_at),
      serverNow: str(r.server_now),
      me: { ...seat(me), deadlineAt: strOrNull(me.deadline_at) },
      opponent: seat(r.opponent),
    };
  } catch (e) {
    if (e instanceof Malformed) return null;
    throw e;
  }
}

export type HomeSections = {
  /** Pending, and I am the one who has to answer. */
  incoming: MatchView[];
  /** Active, and I have not finished my round. */
  yourTurn: MatchView[];
  /** Pending and I sent it, or active and I am done. */
  waiting: MatchView[];
  /** The 10 newest closed matches. */
  recent: MatchView[];
};

const RECENT_LIMIT = 10;
const time = (iso: string | null) => (iso ? Date.parse(iso) : 0);
const iAmChallenger = (view: MatchView) => view.me.userId === view.challengerId;

/** Sorts my matches into the four lists Home shows. Every match lands in exactly one. */
export function homeSections(views: MatchView[]): HomeSections {
  const out: HomeSections = { incoming: [], yourTurn: [], waiting: [], recent: [] };
  for (const view of views) {
    if (view.status === 'pending') {
      (iAmChallenger(view) ? out.waiting : out.incoming).push(view);
    } else if (view.status === 'active') {
      const myTurn = view.me.status === 'waiting' || view.me.status === 'playing';
      (myTurn ? out.yourTurn : out.waiting).push(view);
    } else {
      out.recent.push(view);
    }
  }
  // What needs an answer or a round soonest comes first; everything else newest first.
  out.incoming.sort((a, b) => time(a.respondBy) - time(b.respondBy));
  out.yourTurn.sort((a, b) => time(a.playBy) - time(b.playBy));
  out.waiting.sort((a, b) => time(b.createdAt) - time(a.createdAt));
  out.recent.sort((a, b) => time(b.settledAt ?? b.createdAt) - time(a.settledAt ?? a.createdAt));
  out.recent = out.recent.slice(0, RECENT_LIMIT);
  return out;
}

/** The screen a match opens: the challenge while it is pending, the match on my turn, else results. */
export function matchRoute(
  view: MatchView,
): `/challenge/${string}` | `/match/${string}` | `/match/${string}/results` {
  if (view.status === 'pending') return `/challenge/${view.id}`;
  const myTurn = view.me.status === 'waiting' || view.me.status === 'playing';
  if (view.status === 'active' && myTurn) return `/match/${view.id}`;
  return `/match/${view.id}/results`;
}

export type Outcome = {
  kind: 'won' | 'lost' | 'draw' | 'void';
  myScore: number | null;
  theirScore: number | null;
  /** My coins after the match minus before it. From the server's result. */
  coinChange: number;
  ratingChange: number | null;
};

/** How a played match ended for me, or null when it is open or was never played. */
export function outcomeFor(view: MatchView): Outcome | null {
  if (view.status !== 'settled' && view.status !== 'void') return null;
  const { ratingBefore, ratingAfter } = view.me;
  const base = {
    myScore: view.me.score,
    theirScore: view.opponent.score,
    ratingChange: ratingBefore === null || ratingAfter === null ? null : ratingAfter - ratingBefore,
  };
  if (view.status === 'void') return { kind: 'void', ...base, coinChange: 0 };
  if (view.winnerId === null) return { kind: 'draw', ...base, coinChange: 0 };
  if (view.winnerId === view.me.userId) {
    // The payout is what the server recorded. The app never works out a fee itself.
    const received = view.result?.winnerReceives ?? view.stake;
    return { kind: 'won', ...base, coinChange: received - view.stake };
  }
  return { kind: 'lost', ...base, coinChange: -view.stake };
}

/**
 * The one-line status of a match in a list. `formatTime` turns an ISO time into the text to
 * show, so this stays independent of the phone's locale.
 */
export function statusLine(
  view: MatchView,
  opponentUsername: string,
  formatTime: (iso: string) => string,
): string {
  switch (view.status) {
    case 'pending':
      return iAmChallenger(view)
        ? `Waiting for @${opponentUsername} to answer`
        : `Wants to play · answer by ${formatTime(view.respondBy)}`;
    case 'active':
      if (view.me.status === 'waiting' || view.me.status === 'playing') {
        return view.playBy ? `Your turn · play by ${formatTime(view.playBy)}` : 'Your turn';
      }
      return `Waiting for @${opponentUsername} to play`;
    case 'declined':
      return 'Declined';
    case 'cancelled':
      return 'Cancelled';
    case 'expired':
      return 'Expired';
    case 'void':
      return 'Void · stakes returned';
    case 'settled': {
      const outcome = outcomeFor(view);
      if (!outcome || outcome.kind === 'draw') return 'Draw';
      return outcome.kind === 'won'
        ? `Won +${outcome.coinChange}`
        : `Lost −${Math.abs(outcome.coinChange)}`;
    }
  }
}

/**
 * The stakes I can pick for a challenge: from the game's minimum up to the lowest of the game's
 * maximum, the guardrail cap and what my balance covers (in steps of ECONOMY.STAKE_STEP).
 * Null when my balance does not cover the minimum. A range, never a suggestion (ROADMAP §3.16).
 */
export function stakeRange(
  game: { minStake: number; maxStake: number },
  guardrailMax: number,
  balance: number,
): { min: number; max: number } | null {
  const affordable = Math.floor(balance / ECONOMY.STAKE_STEP) * ECONOMY.STAKE_STEP;
  const max = Math.min(game.maxStake, guardrailMax, affordable);
  return max >= game.minStake ? { min: game.minStake, max } : null;
}

/** One plain line for a refused challenge action. */
export function challengeErrorMessage(code: ApiErrorCode | 'network'): string {
  switch (code) {
    case 'insufficient_funds':
      return "You don't have enough coins for this stake.";
    case 'stake_over_limit':
      return 'That stake is above the limit for the two of you.';
    case 'invalid_stake':
      return "That stake isn't allowed for this game.";
    case 'not_friends':
      return 'You can only challenge friends.';
    case 'user_not_found':
      return "That player doesn't exist any more.";
    case 'game_not_available':
      return "That game isn't available right now.";
    case 'challenge_expired':
      return 'This challenge has expired.';
    case 'match_not_pending':
      return 'This challenge has already been answered.';
    case 'match_not_found':
      return "This challenge isn't there any more.";
    case 'not_recipient':
    case 'not_challenger':
      return "That isn't yours to do.";
    case 'network':
      return "Can't reach Versus. Check your connection and try again.";
    default:
      return 'Something went wrong. Please try again.';
  }
}
