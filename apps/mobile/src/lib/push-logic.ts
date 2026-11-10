// Pure module: no React Native or Expo imports, so Vitest can run it in Node.

/** In-app routes a notification may open. Must match PushNotification in _shared/push.ts. */
const ALLOWED_ROUTES = ['/friends'] as const;
export type NotificationRoute = (typeof ALLOWED_ROUTES)[number];

/**
 * The route a tapped notification should open, or null. Notification data comes from outside
 * the app, so only exact matches from the allowlist are followed, never an arbitrary link.
 */
export function notificationRoute(data: unknown): NotificationRoute | null {
  if (typeof data !== 'object' || data === null) return null;
  const { url } = data as { url?: unknown };
  return ALLOWED_ROUTES.find((route) => route === url) ?? null;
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
