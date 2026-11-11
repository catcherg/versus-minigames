// Pure module: no React Native or Expo imports, so Vitest can run it in Node.
// The phone's clock is not trusted for a round. The app measures how far it is from the
// server's clock once per /start response and shows every countdown and timer in server time.
// The server still decides what counts: this only makes the screen agree with it.

/** The local time halfway through a request, so half the round trip is not counted as offset. */
export function midpoint(sentAtMs: number, receivedAtMs: number): number {
  return (sentAtMs + receivedAtMs) / 2;
}

/** Server time minus local time, in ms. `localNowMs` is the midpoint of the request. */
export function clockOffsetMs(serverNowIso: string, localNowMs: number): number {
  const server = Date.parse(serverNowIso);
  if (!Number.isFinite(server)) throw new Error('unparsable server time');
  return Math.round(server - localNowMs);
}

/** The server's time now, from the measured offset. */
export function serverNowMs(offsetMs: number, localNowMs: number): number {
  return localNowMs + offsetMs;
}
