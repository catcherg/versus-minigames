import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/api/api-error';
import { fetchMatch, sendAction, startMatch } from '@/api/matches';
import { type ActionQueue, createActionQueue } from '@/lib/action-queue';
import { clockOffsetMs, midpoint, serverNowMs } from '@/lib/server-clock';

export type RoundPhase =
  'idle' | 'loading' | 'countdown' | 'playing' | 'syncing' | 'done' | 'error';

export type Round = {
  publicConfig: unknown;
  publicState: unknown;
  /** The score from the server's last answer. */
  score: number;
  /** Server ms: when the round starts (after the countdown) and when it ends. */
  startsAtMs: number;
  endsAtMs: number;
};

const TICK_MS = 100;
const SYNC_EVERY_MS = 700;
const SYNC_TRIES = 10;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Owns one round of a match. `begin()` calls /start (safe to repeat, so reopening the app in
 * the middle of a round resumes it), measures the server clock, and sends inputs one at a
 * time. Every time shown comes from the server's clock, and the score is the server's.
 */
export function useMatchRound(matchId: string) {
  const [phase, setPhase] = useState<RoundPhase>('idle');
  const [round, setRound] = useState<Round | null>(null);
  // Server time now, refreshed every 100 ms while a round is on screen.
  const [now, setNow] = useState(0);

  const offsetRef = useRef(0);
  const queueRef = useRef<ActionQueue | null>(null);
  const aliveRef = useRef(true);
  const syncingRef = useRef(false);

  const nowMs = useCallback(() => serverNowMs(offsetRef.current, Date.now()), []);

  // The round is over on the server's clock, or the server said so: wait for the last answer,
  // then ask the server to close the round until it reports that it has.
  const sync = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setPhase('syncing');
    try {
      await queueRef.current?.idle();
      queueRef.current?.stop();
      for (let i = 0; i < SYNC_TRIES && aliveRef.current; i++) {
        try {
          const view = await fetchMatch(matchId);
          if (
            view.status !== 'active' ||
            view.me.status === 'finished' ||
            view.me.status === 'forfeited'
          ) {
            if (aliveRef.current) setPhase('done');
            return;
          }
        } catch {
          // Try again: the round is safe on the server whatever the connection does.
        }
        await wait(SYNC_EVERY_MS);
      }
      if (aliveRef.current) setPhase('error');
    } finally {
      syncingRef.current = false;
    }
  }, [matchId]);

  const begin = useCallback(async () => {
    setPhase('loading');
    queueRef.current?.stop();
    try {
      const sentAt = Date.now();
      const res = await startMatch(matchId);
      if (!aliveRef.current) return;
      offsetRef.current = clockOffsetMs(res.serverNow, midpoint(sentAt, Date.now()));
      const startsAtMs = Date.parse(res.startedAt);
      const endsAtMs = startsAtMs + res.roundLimitMs;
      setRound({
        publicConfig: res.publicConfig,
        publicState: res.publicState,
        score: res.score,
        startsAtMs,
        endsAtMs,
      });
      queueRef.current = createActionQueue({
        firstSeq: res.nextSeq,
        send: (seq, action) => sendAction(matchId, seq, action),
        onResult: (answer) => {
          if (!aliveRef.current) return;
          setRound((r) => (r ? { ...r, publicState: answer.publicState, score: answer.score } : r));
        },
        onStop: (reason) => {
          if (!aliveRef.current) return;
          if (reason === 'error') setPhase('error');
          else void sync();
        },
      });
      const t = nowMs();
      setNow(t);
      if (res.finished || t >= endsAtMs) void sync();
      else setPhase(t < startsAtMs ? 'countdown' : 'playing');
    } catch (e) {
      if (!aliveRef.current) return;
      const code = e instanceof ApiError ? e.code : 'internal';
      // The match is over or my round already ended: the results screen shows how.
      if (code === 'match_not_active' || code === 'not_playing') setPhase('done');
      else setPhase('error');
    }
  }, [matchId, nowMs, sync]);

  // The clock: moves the phase on by the server's time, never by counting ticks.
  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'playing') return;
    const timer = setInterval(() => {
      const t = nowMs();
      setNow(t);
      if (!round) return;
      if (t >= round.endsAtMs) void sync();
      else if (phase === 'countdown' && t >= round.startsAtMs) setPhase('playing');
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [phase, round, nowMs, sync]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      queueRef.current?.stop();
    };
  }, []);

  /** Sends one input. Ignored outside the round's window. Never a score. */
  const act = useCallback(
    (action: unknown) => {
      if (phase === 'playing') queueRef.current?.push(action);
    },
    [phase],
  );

  return { phase, round, now, nowMs, act, begin };
}
