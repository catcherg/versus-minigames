// Who wins a match, from the two players' seats (ROADMAP §8 settlement table, ADR 0004).
// The API calls this and passes the result to settle_match(), so the rules live in one place.

export type SeatStatus = 'waiting' | 'playing' | 'finished' | 'forfeited';
export type Seat<S> = { status: SeatStatus; state: S | null };

export type Settlement =
  | { kind: 'wait' }
  | { kind: 'void' }
  | { kind: 'draw'; reason: 'draw' }
  | { kind: 'win'; winner: 'a' | 'b'; reason: 'score' | 'tiebreak' | 'forfeit' };

function finishedState<S>(seat: Seat<S>): S {
  if (seat.state === null) throw new Error('a finished seat must have a state');
  return seat.state;
}

export function decideSettlement<S>(
  game: { score(state: S): number; tiebreak(a: S, b: S): number },
  a: Seat<S>,
  b: Seat<S>,
): Settlement {
  const aForfeited = a.status === 'forfeited';
  const bForfeited = b.status === 'forfeited';
  if (aForfeited && bForfeited) return { kind: 'void' };
  // A forfeit ends the match at once, whether or not the other player has played (ADR 0004).
  if (aForfeited) return { kind: 'win', winner: 'b', reason: 'forfeit' };
  if (bForfeited) return { kind: 'win', winner: 'a', reason: 'forfeit' };

  if (a.status !== 'finished' || b.status !== 'finished') return { kind: 'wait' };

  const stateA = finishedState(a);
  const stateB = finishedState(b);
  const scoreA = game.score(stateA);
  const scoreB = game.score(stateB);
  if (scoreA !== scoreB) {
    return { kind: 'win', winner: scoreA > scoreB ? 'a' : 'b', reason: 'score' };
  }
  const tiebreak = game.tiebreak(stateA, stateB);
  if (tiebreak === 0) return { kind: 'draw', reason: 'draw' };
  return { kind: 'win', winner: tiebreak > 0 ? 'a' : 'b', reason: 'tiebreak' };
}
