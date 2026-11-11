import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { LIMITS } from '../_shared/game-core.ts';
import type { ApiEnv, AppDeps } from './deps.ts';
import { ApiFailure, errorResponse } from './errors.ts';
import { challengesRoutes } from './routes/challenges.ts';
import { friendsRoutes } from './routes/friends.ts';
import { health } from './routes/health.ts';
import { internalRoutes } from './routes/internal.ts';
import { invitesRoutes } from './routes/invites.ts';
import { matchesRoutes } from './routes/matches.ts';
import { profileRoutes } from './routes/profile.ts';
import { walletRoutes } from './routes/wallet.ts';

export type ApiApp = ReturnType<typeof createApp>;

// No return annotation: basePath('/api') changes Hono's type parameters, so let TS infer them.
export function createApp(deps: AppDeps) {
  // Supabase serves this function under /functions/v1/api and passes the path on as /api/...,
  // so every route sits under the function name (supabase.com/docs/guides/functions/routing).
  const app = new Hono<ApiEnv>().basePath('/api');

  app.use(
    '*',
    bodyLimit({
      maxSize: LIMITS.MAX_ACTION_BYTES, // ROADMAP §9.6
      onError: (c) => errorResponse(c, new ApiFailure('payload_too_large')),
    }),
  );
  app.route('/health', health);
  app.route('/profile', profileRoutes(deps));
  app.route('/friends', friendsRoutes(deps));
  app.route('/invites', invitesRoutes(deps));
  app.route('/wallet', walletRoutes(deps));
  app.route('/challenges', challengesRoutes(deps));
  app.route('/matches', matchesRoutes(deps));
  app.route('/internal', internalRoutes(deps));

  app.notFound((c) => errorResponse(c, new ApiFailure('not_found')));
  app.onError((err, c) => {
    if (err instanceof ApiFailure) return errorResponse(c, err);
    // Log the error class only: messages can carry database or token details.
    console.error('unhandled', err instanceof Error ? err.name : typeof err);
    return errorResponse(c, new ApiFailure('internal', 'internal error'));
  });
  return app;
}
