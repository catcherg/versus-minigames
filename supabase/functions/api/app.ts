import { Hono } from 'hono';
import { health } from './routes/health.ts';

// Supabase serves this function under /functions/v1/api and passes the path on as /api/...,
// so every route sits under the function name (supabase.com/docs/guides/functions/routing).
export const app = new Hono().basePath('/api');

app.route('/health', health);
