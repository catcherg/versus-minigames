import { supabase } from '@/lib/supabase';
import { type HistoryRow, type LedgerEntryRow, toHistoryRows } from '@/lib/wallet';

import { apiPost } from './client';
import type { WalletRefillResponse } from './types';

const HISTORY_LIMIT = 50;

// Reads: directly under RLS, which only returns the signed-in user's account and entries.

export async function fetchBalance(userId: string): Promise<number> {
  const { data, error } = await supabase
    .from('accounts')
    .select('balance')
    .eq('user_id', userId)
    .single<{ balance: number }>();
  if (error) throw error;
  return data.balance;
}

/** The newest coin movements on my account, each with its transaction. */
export async function fetchHistory(): Promise<HistoryRow[]> {
  const { data, error } = await supabase
    .from('ledger_entries')
    .select('id, amount, ledger_txns(kind, match_id, created_at)')
    .order('id', { ascending: false })
    .limit(HISTORY_LIMIT)
    .returns<LedgerEntryRow[]>();
  if (error) throw error;
  return toHistoryRows(data);
}

/** When I last claimed a refill, or null. Only used to show the cooldown. */
export async function fetchLastRefillAt(): Promise<string | null> {
  const { data, error } = await supabase
    .from('ledger_txns')
    .select('created_at')
    .eq('kind', 'refill')
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle<{ created_at: string }>();
  if (error) throw error;
  return data?.created_at ?? null;
}

// Write: through the API. The app has no write access to the wallet tables.

export function claimRefill(): Promise<WalletRefillResponse> {
  return apiPost<WalletRefillResponse>('/wallet/refill', {});
}
