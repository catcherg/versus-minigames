import { describe, expect, it } from 'vitest';
import { decideSettlement } from '../src/index.ts';

type StubState = { pts: number; tb: number };
const stub = {
  score: (s: StubState) => s.pts,
  tiebreak: (a: StubState, b: StubState) => a.tb - b.tb,
};

const fin = (pts: number, tb = 0) => ({ status: 'finished' as const, state: { pts, tb } });
const seat = (status: 'waiting' | 'playing' | 'forfeited') => ({ status, state: null });

describe('decideSettlement (ROADMAP §8 settlement table)', () => {
  it.each([
    ['higher score wins', fin(9), fin(7), { kind: 'win', winner: 'a', reason: 'score' }],
    ['higher score wins (b)', fin(3), fin(7), { kind: 'win', winner: 'b', reason: 'score' }],
    [
      'equal scores go to the tiebreak',
      fin(7, 1),
      fin(7, 2),
      { kind: 'win', winner: 'b', reason: 'tiebreak' },
    ],
    [
      'equal scores go to the tiebreak (a)',
      fin(7, 3),
      fin(7, 2),
      { kind: 'win', winner: 'a', reason: 'tiebreak' },
    ],
    [
      'equal scores and tiebreak are a draw',
      fin(7, 1),
      fin(7, 1),
      { kind: 'draw', reason: 'draw' },
    ],
    [
      'finished beats forfeited',
      fin(0),
      seat('forfeited'),
      { kind: 'win', winner: 'a', reason: 'forfeit' },
    ],
    [
      'a forfeit ends it even if the other has not played',
      seat('forfeited'),
      seat('waiting'),
      { kind: 'win', winner: 'b', reason: 'forfeit' },
    ],
    [
      'a forfeit ends it while the other is playing',
      seat('playing'),
      seat('forfeited'),
      { kind: 'win', winner: 'a', reason: 'forfeit' },
    ],
    ['both forfeited is void', seat('forfeited'), seat('forfeited'), { kind: 'void' }],
    ['one finished, one waiting: wait', fin(5), seat('waiting'), { kind: 'wait' }],
    ['one finished, one playing: wait', seat('playing'), fin(5), { kind: 'wait' }],
    ['nobody has played: wait', seat('waiting'), seat('waiting'), { kind: 'wait' }],
  ])('%s', (_name, a, b, expected) => {
    expect(decideSettlement(stub, a, b)).toEqual(expected);
  });

  it('does not ask for the tiebreak when the scores differ', () => {
    const game = {
      score: stub.score,
      tiebreak: (): number => {
        throw new Error('tiebreak must not be called');
      },
    };
    expect(decideSettlement(game, fin(2), fin(1))).toEqual({
      kind: 'win',
      winner: 'a',
      reason: 'score',
    });
  });

  it('throws for a finished seat with no state', () => {
    expect(() => decideSettlement(stub, { status: 'finished', state: null }, fin(1))).toThrow();
  });
});
