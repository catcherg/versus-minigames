import { describe, expect, it } from 'vitest';

import { ApiError } from '../api/api-error';
import type { MatchActionResponse } from '../api/types';

import { createActionQueue, MAX_WAITING } from './action-queue';

type Sent = {
  seq: number;
  action: unknown;
  resolve: (res: MatchActionResponse) => void;
  reject: (error: unknown) => void;
};

const answer = (score: number, finished = false): MatchActionResponse => ({
  outcome: { counted: true, taps: score },
  publicState: { taps: score },
  score,
  finished,
  matchStatus: 'active',
});

/** Lets every pending promise callback run. */
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

function harness(firstSeq = 0) {
  const sent: Sent[] = [];
  const results: number[] = [];
  const stops: string[] = [];
  const delays: number[] = [];
  let releaseDelay: (() => void) | null = null;
  const queue = createActionQueue({
    firstSeq,
    send: (seq, action) =>
      new Promise<MatchActionResponse>((resolve, reject) => {
        sent.push({ seq, action, resolve, reject });
      }),
    onResult: (res) => results.push(res.score),
    onStop: (reason) => stops.push(reason),
    delay: (ms) =>
      new Promise<void>((resolve) => {
        delays.push(ms);
        releaseDelay = resolve;
      }),
  });
  const last = () => sent[sent.length - 1] as Sent;
  return { queue, sent, results, stops, delays, last, release: () => releaseDelay?.() };
}

const tap = { type: 'tap' };

describe('createActionQueue', () => {
  it('sends one action at a time, with seq counting up from firstSeq', async () => {
    const h = harness(3);
    h.queue.push(tap);
    h.queue.push(tap);
    h.queue.push(tap);
    await settle();
    expect(h.sent.map((s) => s.seq)).toEqual([3]);
    h.last().resolve(answer(1));
    await settle();
    expect(h.sent.map((s) => s.seq)).toEqual([3, 4]);
    h.last().resolve(answer(2));
    await settle();
    h.last().resolve(answer(3));
    await settle();
    expect(h.sent.map((s) => s.seq)).toEqual([3, 4, 5]);
    expect(h.results).toEqual([1, 2, 3]);
    expect(h.stops).toEqual([]);
  });

  it('sends the action it was given and nothing else', async () => {
    const h = harness();
    h.queue.push({ type: 'tap' });
    await settle();
    expect(h.last().action).toEqual({ type: 'tap' });
  });

  it('stops when the server says the round is finished', async () => {
    const h = harness();
    h.queue.push(tap);
    h.queue.push(tap);
    await settle();
    h.last().resolve(answer(1, true));
    await settle();
    expect(h.stops).toEqual(['finished']);
    expect(h.sent.length).toBe(1);
    h.queue.push(tap);
    await settle();
    expect(h.sent.length).toBe(1);
    expect(h.results).toEqual([1]);
  });

  it.each(['round_over', 'match_not_active', 'not_playing'] as const)(
    '%s ends the round and drops what was queued',
    async (code) => {
      const h = harness();
      h.queue.push(tap);
      h.queue.push(tap);
      h.queue.push(tap);
      await settle();
      h.last().reject(new ApiError(409, code));
      await settle();
      expect(h.stops).toEqual(['round_over']);
      expect(h.sent.length).toBe(1);
      expect(h.results).toEqual([]);
    },
  );

  it.each(['seq_conflict', 'invalid_action', 'internal'] as const)(
    '%s stops with an error',
    async (code) => {
      const h = harness();
      h.queue.push(tap);
      h.queue.push(tap);
      await settle();
      h.last().reject(new ApiError(409, code));
      await settle();
      expect(h.stops).toEqual(['error']);
      expect(h.sent.length).toBe(1);
    },
  );

  it('an action sent during the countdown is dropped and the queue carries on', async () => {
    const h = harness();
    h.queue.push(tap);
    h.queue.push(tap);
    await settle();
    h.last().reject(new ApiError(409, 'round_not_started'));
    await settle();
    // The refused action used no seq: the next one is sent with the same number.
    expect(h.sent.map((s) => s.seq)).toEqual([0, 0]);
    expect(h.stops).toEqual([]);
    h.last().resolve(answer(1));
    await settle();
    expect(h.results).toEqual([1]);
  });

  it('retries the same seq once after 300 ms when the network fails', async () => {
    const h = harness();
    h.queue.push(tap);
    await settle();
    h.last().reject(ApiError.network());
    await settle();
    expect(h.delays).toEqual([300]);
    expect(h.sent.length).toBe(1);
    h.release();
    await settle();
    expect(h.sent.map((s) => s.seq)).toEqual([0, 0]);
    h.last().resolve(answer(1));
    await settle();
    expect(h.results).toEqual([1]);
    expect(h.stops).toEqual([]);
  });

  it('gives up after the retry fails too', async () => {
    const h = harness();
    h.queue.push(tap);
    h.queue.push(tap);
    await settle();
    h.last().reject(ApiError.network());
    await settle();
    h.release();
    await settle();
    h.last().reject(ApiError.network());
    await settle();
    expect(h.stops).toEqual(['error']);
    expect(h.sent.length).toBe(2);
  });

  it('a later network failure gets its own retry', async () => {
    const h = harness();
    h.queue.push(tap);
    await settle();
    h.last().reject(ApiError.network());
    await settle();
    h.release();
    await settle();
    h.last().resolve(answer(1));
    await settle();
    h.queue.push(tap);
    await settle();
    h.last().reject(ApiError.network());
    await settle();
    expect(h.delays).toEqual([300, 300]);
    expect(h.stops).toEqual([]);
  });

  it('idle() resolves when nothing is queued or in flight', async () => {
    const h = harness();
    let idle = false;
    void h.queue.idle().then(() => (idle = true));
    await settle();
    expect(idle).toBe(true);

    h.queue.push(tap);
    h.queue.push(tap);
    let later = false;
    void h.queue.idle().then(() => (later = true));
    await settle();
    expect(later).toBe(false);
    h.last().resolve(answer(1));
    await settle();
    expect(later).toBe(false);
    h.last().resolve(answer(2));
    await settle();
    expect(later).toBe(true);
  });

  it('idle() also resolves when the queue stops', async () => {
    const h = harness();
    h.queue.push(tap);
    h.queue.push(tap);
    let idle = false;
    void h.queue.idle().then(() => (idle = true));
    await settle();
    h.last().reject(new ApiError(409, 'round_over'));
    await settle();
    expect(idle).toBe(true);
  });

  it('keeps at most 20 actions waiting and drops the rest', async () => {
    const h = harness();
    for (let i = 0; i < 40; i++) h.queue.push(tap);
    await settle();
    expect(MAX_WAITING).toBe(20);
    // One in flight, 20 waiting.
    for (let i = 0; i < 30; i++) {
      if (h.sent.length <= i) break;
      (h.sent[i] as Sent).resolve(answer(i + 1));
      await settle();
    }
    expect(h.sent.length).toBe(21);
    expect(h.stops).toEqual([]);
  });

  it('stop() sends nothing more and reports nothing', async () => {
    const h = harness();
    h.queue.push(tap);
    h.queue.push(tap);
    await settle();
    h.queue.stop();
    h.last().resolve(answer(1));
    await settle();
    h.queue.push(tap);
    await settle();
    expect(h.sent.length).toBe(1);
    expect(h.results).toEqual([]);
    expect(h.stops).toEqual([]);
  });
});
