// Pure module: no React Native or Expo imports, so Vitest can run it in Node.
// Sends a round's inputs to the server one at a time. The server only accepts an action whose
// seq is the next one (ROADMAP §9.6), so the next action waits for the previous answer. The
// queue carries inputs only: the score is whatever the server answers.
import { ApiError } from '../api/api-error';
import type { MatchActionResponse } from '../api/types';

/** A tap game can produce input faster than the network answers. Extra input is dropped. */
export const MAX_WAITING = 20;
const RETRY_DELAY_MS = 300;

export type StopReason = 'round_over' | 'finished' | 'error';

export type ActionQueue = {
  /** Queues one input. Ignored once the queue has stopped or when it is full. */
  push(action: unknown): void;
  /** Resolves when nothing is queued or in flight. */
  idle(): Promise<void>;
  /** Stops for good, silently: nothing more is sent or reported. */
  stop(): void;
};

export function createActionQueue(opts: {
  /** The seq of the first action: `nextSeq` from /start. */
  firstSeq: number;
  send(seq: number, action: unknown): Promise<MatchActionResponse>;
  onResult(res: MatchActionResponse): void;
  onStop(reason: StopReason): void;
  /** Injected in tests. */
  delay?: (ms: number) => Promise<void>;
}): ActionQueue {
  const delay = opts.delay ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let nextSeq = opts.firstSeq;
  let waiting: unknown[] = [];
  let inFlight = false;
  let stopped = false;
  let idleWaiters: (() => void)[] = [];

  function settleIdle() {
    if (inFlight || waiting.length > 0) return;
    const resolvers = idleWaiters;
    idleWaiters = [];
    for (const resolve of resolvers) resolve();
  }

  function halt(reason: StopReason) {
    stopped = true;
    waiting = [];
    inFlight = false;
    opts.onStop(reason);
    settleIdle();
  }

  async function run(action: unknown, retried: boolean): Promise<void> {
    try {
      const res = await opts.send(nextSeq, action);
      if (stopped) return;
      nextSeq += 1;
      opts.onResult(res);
      if (res.finished) return halt('finished');
    } catch (e) {
      if (stopped) return;
      const code = e instanceof ApiError ? e.code : 'internal';
      if (code === 'network' && !retried) {
        // The request may not have arrived: the same seq is safe to send again, because the
        // server refuses a seq it has already recorded.
        await delay(RETRY_DELAY_MS);
        if (stopped) return;
        return run(action, true);
      }
      if (code === 'round_over' || code === 'match_not_active' || code === 'not_playing') {
        return halt('round_over');
      }
      // Sent a moment before the countdown ended: that input is lost, the round goes on.
      if (code !== 'round_not_started') return halt('error');
    }
    inFlight = false;
    pump();
  }

  function pump() {
    if (stopped || inFlight) return;
    if (waiting.length === 0) return settleIdle();
    inFlight = true;
    void run(waiting.shift(), false);
  }

  return {
    push(action) {
      if (stopped || waiting.length >= MAX_WAITING) return;
      waiting.push(action);
      pump();
    },
    idle() {
      if (!inFlight && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
    stop() {
      stopped = true;
      waiting = [];
      inFlight = false;
      settleIdle();
    },
  };
}
