// Pure module: no React Native or Expo imports, so Vitest can run it in Node.

/** In-app routes a notification may open. Must match PushRoute in _shared/push.ts. */
export type NotificationRoute =
  '/friends' | `/challenge/${string}` | `/match/${string}` | `/match/${string}/results`;

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ROUTE_PATTERNS = [
  /^\/friends$/,
  new RegExp(`^/challenge/${ID}$`, 'i'),
  new RegExp(`^/match/${ID}$`, 'i'),
  new RegExp(`^/match/${ID}/results$`, 'i'),
];

/**
 * The route a tapped notification should open, or null. Notification data comes from outside
 * the app, so only these exact shapes are followed (a fixed path, or a path with a match id),
 * never an arbitrary link.
 */
export function notificationRoute(data: unknown): NotificationRoute | null {
  if (typeof data !== 'object' || data === null) return null;
  const { url } = data as { url?: unknown };
  if (typeof url !== 'string') return null;
  return ROUTE_PATTERNS.some((pattern) => pattern.test(url)) ? (url as NotificationRoute) : null;
}

/** The match id in a challenge or match route, or null for a route without one. */
export function matchIdOf(route: NotificationRoute): string | null {
  return new RegExp(`^/(?:challenge|match)/(${ID})(?:/results)?$`, 'i').exec(route)?.[1] ?? null;
}

/**
 * The EAS project id that Expo push tokens are tied to: `extra.eas.projectId` from the app
 * config, then the EAS config. Null until `eas init` has been run (ROADMAP task 0.7).
 */
export function readEasProjectId(extra: unknown, easConfig: unknown): string | null {
  const fromExtra = (extra as { eas?: { projectId?: unknown } } | null | undefined)?.eas?.projectId;
  if (typeof fromExtra === 'string' && fromExtra) return fromExtra;
  const fromEas = (easConfig as { projectId?: unknown } | null | undefined)?.projectId;
  if (typeof fromEas === 'string' && fromEas) return fromEas;
  return null;
}

/** Mirrors the CHECK on push_tokens.token (migration 0001). */
export function isExpoPushToken(token: string): boolean {
  return token.length <= 255 && /^Expo(nent)?PushToken\[.+\]$/.test(token);
}
