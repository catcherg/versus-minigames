/** Response of `GET /functions/v1/api/health` (supabase/functions/api/routes/health.ts). */
export type Health = { status: 'ok'; api: string; gameCore: string };

const HEALTH_TIMEOUT_MS = 5_000;

function isHealth(value: unknown): value is Health {
  if (typeof value !== 'object' || value === null) return false;
  const body = value as Record<string, unknown>;
  return body.status === 'ok' && typeof body.api === 'string' && typeof body.gameCore === 'string';
}

export async function fetchHealth(): Promise<Health> {
  // Read with direct property access so Expo inlines the value at build time.
  const base = process.env.EXPO_PUBLIC_API_URL;
  if (!base) throw new Error('EXPO_PUBLIC_API_URL is not set (see apps/mobile/.env.example)');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
  try {
    const res = await fetch(`${base.replace(/\/+$/, '')}/health`, { signal: controller.signal });
    if (!res.ok) throw new Error(`GET /health returned HTTP ${res.status}`);
    const body: unknown = await res.json();
    if (!isHealth(body)) throw new Error('GET /health returned an unexpected body');
    return body;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`GET /health timed out after ${HEALTH_TIMEOUT_MS} ms`, { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
