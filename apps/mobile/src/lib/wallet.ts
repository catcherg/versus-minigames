// Pure wallet helpers for the app's screens. The server decides every coin movement; nothing
// here changes a balance.
import { ECONOMY } from '@versus/game-core';

export type LedgerKind = 'grant' | 'refill' | 'stake_lock' | 'settle' | 'refund';

export type HistoryRow = {
  id: number;
  amount: number;
  kind: LedgerKind;
  matchId: string | null;
  createdAt: string;
};

/** A `ledger_entries` row with its transaction embedded, as PostgREST returns it. */
export type LedgerEntryRow = {
  id: number;
  amount: number;
  ledger_txns: { kind: LedgerKind; match_id: string | null; created_at: string } | null;
};

export function toHistoryRows(rows: LedgerEntryRow[]): HistoryRow[] {
  return rows.flatMap((row) =>
    row.ledger_txns
      ? [
          {
            id: row.id,
            amount: row.amount,
            kind: row.ledger_txns.kind,
            matchId: row.ledger_txns.match_id,
            createdAt: row.ledger_txns.created_at,
          },
        ]
      : [],
  );
}

const LABELS: Record<LedgerKind, string> = {
  grant: 'Starter coins',
  refill: 'Refill',
  stake_lock: 'Stake locked',
  settle: 'Match won',
  refund: 'Stake refunded',
};

export function historyLabel(kind: LedgerKind, amount: number): string {
  return LABELS[kind] ?? (amount >= 0 ? 'Coins added' : 'Coins removed');
}

/** 1040 → "1,040". Grouped by hand: `Intl` support differs between Hermes builds. */
export function formatCoins(amount: number, opts: { signed?: boolean } = {}): string {
  const digits = String(Math.abs(Math.trunc(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (!opts.signed || amount === 0) return amount < 0 ? `−${digits}` : digits;
  return amount > 0 ? `+${digits}` : `−${digits}`;
}

export type RefillState =
  | { canRefill: true }
  | { canRefill: false; reason: 'balance' }
  | { canRefill: false; reason: 'cooldown'; availableAt: Date };

/** Drives the refill button only. `claim_refill()` on the server applies the real rule. */
export function refillState(balance: number, lastRefillAt: Date | null, now: Date): RefillState {
  if (balance >= ECONOMY.REFILL_THRESHOLD) return { canRefill: false, reason: 'balance' };
  if (lastRefillAt) {
    const availableAt = new Date(lastRefillAt.getTime() + ECONOMY.REFILL_COOLDOWN_H * 3_600_000);
    if (now.getTime() < availableAt.getTime()) {
      return { canRefill: false, reason: 'cooldown', availableAt };
    }
  }
  return { canRefill: true };
}
