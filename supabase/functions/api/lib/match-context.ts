// Pure parsers from the jsonb the SQL match functions return to typed values. The database is
// ours, but a wrong shape must stop the request (500 internal) and never reach game-core or a
// client. toMatchView copies only the fields of the contract, so nothing else can leak.
import type { MatchResult, MatchSeat, MatchStatus, MatchView, PlayerStatus } from '../contract.ts';
import { ApiFailure } from '../errors.ts';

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

type Row = Record<string, unknown>;

const internal = () => new ApiFailure('internal', 'internal error');

function row(value: unknown): Row {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw internal();
  return value as Row;
}
function str(value: unknown): string {
  if (typeof value !== 'string') throw internal();
  return value;
}
function strOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : str(value);
}
function int(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) throw internal();
  return value;
}
function intOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : int(value);
}
function nonNegative(value: unknown): number {
  const n = int(value);
  if (n < 0) throw internal();
  return n;
}
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  const found = allowed.find((a) => a === value);
  if (!found) throw internal();
  return found;
}
function oneOfOrNull<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return value === null || value === undefined ? null : oneOf(value, allowed);
}

/** One player's side of a match, as match_player_context() and start_round() return it. */
export type PlayerContext = {
  gameId: string;
  matchStatus: MatchStatus;
  /** Null while the challenge is pending: the player rows do not exist yet. */
  playerStatus: PlayerStatus | null;
  state: unknown;
  nextSeq: number;
  score: number;
  config: unknown;
  /** Server-measured ms since the round started. Negative during the countdown, null before /start. */
  elapsedMs: number | null;
  startedAt: string | null;
  deadlineAt: string | null;
  pastDeadline: boolean;
  serverNow: string;
};

export function parsePlayerContext(data: unknown): PlayerContext {
  const r = row(data);
  if (typeof r.past_deadline !== 'boolean') throw internal();
  return {
    gameId: str(r.game_id),
    matchStatus: oneOf(r.match_status, MATCH_STATUSES),
    playerStatus: oneOfOrNull(r.player_status, PLAYER_STATUSES),
    state: r.state ?? null,
    // Null in the database before the challenge is accepted (next_seq) and before /start (score).
    nextSeq: r.next_seq === null || r.next_seq === undefined ? 0 : nonNegative(r.next_seq),
    score: intOrNull(r.score) ?? 0,
    config: r.config ?? null,
    elapsedMs: intOrNull(r.elapsed_ms),
    startedAt: strOrNull(r.started_at),
    deadlineAt: strOrNull(r.deadline_at),
    pastDeadline: r.past_deadline,
    serverNow: str(r.server_now),
  };
}

export type SettleSeat = {
  userId: string;
  status: PlayerStatus;
  state: unknown;
  score: number | null;
  rating: number;
  ratedGames: number;
};

/** Everything needed to decide a settlement. The seats are null until the match is accepted. */
export type SettleContext = {
  status: MatchStatus;
  gameId: string;
  stake: number;
  config: unknown;
  challenger: SettleSeat | null;
  opponent: SettleSeat | null;
};

function parseSettleSeat(data: unknown): SettleSeat {
  const r = row(data);
  return {
    userId: str(r.user_id),
    status: oneOf(r.status, PLAYER_STATUSES),
    state: r.state ?? null,
    score: intOrNull(r.score),
    rating: int(r.rating),
    ratedGames: nonNegative(r.rated_games),
  };
}

/** Parses settle_context(). Null means the match does not exist. */
export function parseSettleContext(data: unknown): SettleContext {
  if (data === null || data === undefined) throw new ApiFailure('match_not_found');
  const r = row(data);
  const status = oneOf(r.status, MATCH_STATUSES);
  const challengerId = str(r.challenger_id);
  const opponentId = str(r.opponent_id);
  const base = { status, gameId: str(r.game_id), stake: int(r.stake), config: r.config ?? null };

  if (r.players === null || r.players === undefined) {
    // Only a match that was never accepted has no player rows.
    if (status === 'active' || status === 'settled' || status === 'void') throw internal();
    return { ...base, challenger: null, opponent: null };
  }
  if (!Array.isArray(r.players) || r.players.length !== 2) throw internal();
  const seats = r.players.map(parseSettleSeat);
  const challenger = seats.find((s) => s.userId === challengerId);
  const opponent = seats.find((s) => s.userId === opponentId);
  if (!challenger || !opponent || challenger === opponent) throw internal();
  return { ...base, challenger, opponent };
}

function parseSeat(data: unknown): MatchSeat {
  const r = row(data);
  return {
    userId: str(r.user_id),
    status: oneOfOrNull(r.status, PLAYER_STATUSES),
    score: intOrNull(r.score),
    startedAt: strOrNull(r.started_at),
    finishedAt: strOrNull(r.finished_at),
    ratingBefore: intOrNull(r.rating_before),
    ratingAfter: intOrNull(r.rating_after),
  };
}

function parseResult(data: unknown): MatchResult | null {
  if (data === null || data === undefined) return null;
  const r = row(data);
  const scores: Record<string, number | null> = {};
  for (const [userId, score] of Object.entries(row(r.scores ?? {}))) {
    scores[userId] = intOrNull(score);
  }
  return {
    scores,
    reason: oneOf(r.reason, REASONS),
    pot: int(r.pot),
    fee: int(r.fee),
    winnerReceives: intOrNull(r.winner_receives),
  };
}

/** The snake_case view from match_view_for() as the contract's MatchView. */
export function toMatchView(data: unknown): MatchView {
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
    result: parseResult(r.result),
    createdAt: str(r.created_at),
    settledAt: strOrNull(r.settled_at),
    serverNow: str(r.server_now),
    me: { ...parseSeat(me), deadlineAt: strOrNull(me.deadline_at) },
    opponent: parseSeat(r.opponent),
  };
}
