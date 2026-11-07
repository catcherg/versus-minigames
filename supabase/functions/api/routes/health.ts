import { Hono } from 'hono';
import { GAME_CORE_VERSION } from '../../_shared/game-core.ts';
import { API_VERSION } from '../version.ts';

export type Health = { status: 'ok'; api: string; gameCore: string };

export const health = new Hono().get('/', (c) =>
  c.json<Health>({ status: 'ok', api: API_VERSION, gameCore: GAME_CORE_VERSION }),
);
