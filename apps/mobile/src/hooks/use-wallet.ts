import {
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useEffect } from 'react';

import { claimRefill, fetchBalance, fetchHistory, fetchLastRefillAt } from '@/api/wallet';
import type { WalletRefillResponse } from '@/api/types';
import { useSession } from '@/auth/session-provider';
import { supabase } from '@/lib/supabase';
import type { HistoryRow } from '@/lib/wallet';

export const WALLET_BALANCE_KEY = ['wallet', 'balance'] as const;
export const WALLET_HISTORY_KEY = ['wallet', 'history'] as const;
export const WALLET_LAST_REFILL_KEY = ['wallet', 'lastRefill'] as const;

function useMyId(): string | null {
  const auth = useSession();
  return auth.status === 'signedIn' ? auth.session.user.id : null;
}

export function useWalletBalance(): UseQueryResult<number> {
  const myId = useMyId();
  return useQuery({
    queryKey: WALLET_BALANCE_KEY,
    queryFn: () => fetchBalance(myId as string),
    enabled: myId !== null,
  });
}

export function useWalletHistory(): UseQueryResult<HistoryRow[]> {
  const myId = useMyId();
  return useQuery({ queryKey: WALLET_HISTORY_KEY, queryFn: fetchHistory, enabled: myId !== null });
}

/** ISO time of my last refill, or null. */
export function useLastRefillAt(): UseQueryResult<string | null> {
  const myId = useMyId();
  return useQuery({
    queryKey: WALLET_LAST_REFILL_KEY,
    queryFn: fetchLastRefillAt,
    enabled: myId !== null,
  });
}

export function useRefill(): UseMutationResult<WalletRefillResponse, Error, void> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: claimRefill,
    onSuccess: (res) => {
      queryClient.setQueryData(WALLET_BALANCE_KEY, res.balance);
    },
    // Success or refusal, the history and cooldown shown on screen may be out of date.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: WALLET_HISTORY_KEY });
      void queryClient.invalidateQueries({ queryKey: WALLET_LAST_REFILL_KEY });
      void queryClient.invalidateQueries({ queryKey: WALLET_BALANCE_KEY });
    },
  });
}

/**
 * Follows my own `accounts` row over Realtime so the balance changes without a refresh.
 * Mounted once, in the tabs layout. Postgres Changes applies the table's SELECT policy, so only
 * my row ever arrives. If the socket is down the screens still refetch on focus.
 */
export function useWalletSync(): void {
  const myId = useMyId();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!myId) return;
    const channel = supabase
      .channel(`wallet:${myId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'accounts', filter: `user_id=eq.${myId}` },
        (payload) => {
          const balance = (payload.new as { balance?: unknown }).balance;
          if (typeof balance === 'number') queryClient.setQueryData(WALLET_BALANCE_KEY, balance);
          void queryClient.invalidateQueries({ queryKey: WALLET_HISTORY_KEY });
          void queryClient.invalidateQueries({ queryKey: WALLET_LAST_REFILL_KEY });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [myId, queryClient]);
}
