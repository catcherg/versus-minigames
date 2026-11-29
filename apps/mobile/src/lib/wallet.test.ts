import { describe, expect, it } from 'vitest';

import { formatCoins, historyLabel, refillState, toHistoryRows } from './wallet';

const at = (iso: string) => new Date(iso);

describe('historyLabel', () => {
  it.each([
    ['grant', 1000, 'Starter coins'],
    ['refill', 500, 'Refill'],
    ['stake_lock', -50, 'Stake locked'],
    ['settle', 90, 'Match won'],
    ['refund', 50, 'Stake refunded'],
  ] as const)('%s → %s', (kind, amount, label) => {
    expect(historyLabel(kind, amount)).toBe(label);
  });

  it('falls back to a neutral label for a kind this build does not know', () => {
    expect(historyLabel('bonus' as never, 5)).toBe('Coins added');
    expect(historyLabel('bonus' as never, -5)).toBe('Coins removed');
  });
});

describe('formatCoins', () => {
  it('groups thousands', () => {
    expect(formatCoins(0)).toBe('0');
    expect(formatCoins(950)).toBe('950');
    expect(formatCoins(1040)).toBe('1,040');
    expect(formatCoins(1234567)).toBe('1,234,567');
  });

  it('signs gains and losses when asked', () => {
    expect(formatCoins(40, { signed: true })).toBe('+40');
    expect(formatCoins(-50, { signed: true })).toBe('−50');
    expect(formatCoins(-1500, { signed: true })).toBe('−1,500');
    expect(formatCoins(0, { signed: true })).toBe('0');
  });
});

describe('refillState', () => {
  const now = at('2026-11-14T12:00:00Z');

  it('is not offered at 50 or more', () => {
    expect(refillState(50, null, now)).toEqual({ canRefill: false, reason: 'balance' });
    expect(refillState(1000, at('2026-11-01T00:00:00Z'), now)).toEqual({
      canRefill: false,
      reason: 'balance',
    });
  });

  it('is offered below 50 with no earlier refill', () => {
    expect(refillState(49, null, now)).toEqual({ canRefill: true });
  });

  it('waits out the 24 h cooldown', () => {
    expect(refillState(10, at('2026-11-14T00:00:00Z'), now)).toEqual({
      canRefill: false,
      reason: 'cooldown',
      availableAt: at('2026-11-15T00:00:00Z'),
    });
  });

  it('is offered again exactly 24 h later', () => {
    expect(refillState(10, at('2026-11-13T12:00:00Z'), now)).toEqual({ canRefill: true });
  });
});

describe('toHistoryRows', () => {
  it('flattens the embedded transaction', () => {
    expect(
      toHistoryRows([
        {
          id: 7,
          amount: -50,
          ledger_txns: { kind: 'stake_lock', match_id: 'm1', created_at: '2026-11-14T10:00:00Z' },
        },
      ]),
    ).toEqual([
      { id: 7, amount: -50, kind: 'stake_lock', matchId: 'm1', createdAt: '2026-11-14T10:00:00Z' },
    ]);
  });

  it('skips a row whose transaction is missing', () => {
    expect(toHistoryRows([{ id: 8, amount: 5, ledger_txns: null }])).toEqual([]);
  });
});
