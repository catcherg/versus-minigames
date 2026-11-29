import { describe, expect, it } from 'vitest';

import { clockOffsetMs, midpoint, serverNowMs } from './server-clock';

describe('server clock', () => {
  const t = Date.parse('2026-11-20T10:00:00.000Z');

  it('the offset is server time minus local time', () => {
    expect(clockOffsetMs('2026-11-20T10:00:05.000Z', t)).toBe(5000);
  });

  it('a phone that is ahead gives a negative offset', () => {
    expect(clockOffsetMs('2026-11-20T10:00:00.000Z', t + 2000)).toBe(-2000);
  });

  it('reads Postgres timestamps with microseconds and an offset', () => {
    expect(clockOffsetMs('2026-11-20T10:00:05.250123+00:00', t)).toBe(5250);
  });

  it('serverNowMs adds the offset to the local clock', () => {
    expect(serverNowMs(5000, t)).toBe(t + 5000);
    expect(serverNowMs(-2000, t)).toBe(t - 2000);
  });

  it('an unparsable date throws', () => {
    expect(() => clockOffsetMs('soon', t)).toThrow();
    expect(() => clockOffsetMs('', t)).toThrow();
  });

  it('midpoint is halfway through the request, so half the round trip is not counted', () => {
    expect(midpoint(1000, 1400)).toBe(1200);
    // The server stamped its time 200 ms into a 400 ms round trip: the clocks agree.
    expect(clockOffsetMs(new Date(t + 200).toISOString(), midpoint(t, t + 400))).toBe(0);
  });
});
