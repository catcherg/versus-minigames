export type ServerEnv = {
  supabaseUrl: string;
  publishableKey: string;
  secretKey: string;
  /** e.g. https://<invite host>, without a trailing slash. Null until invite links ship. */
  inviteBaseUrl: string | null;
  /** Expo "enhanced push security" access token. Null unless the team turns that on. */
  expoAccessToken: string | null;
  /**
   * What pg_cron must send to POST /internal/sweep (ADR 0004). Null means the route refuses
   * every caller, which is the state of local, test and CI stacks.
   */
  sweepSecret: string | null;
};

type Get = (name: string) => string | undefined;

/** Reads the `default` entry of a JSON key dictionary such as SUPABASE_SECRET_KEYS. */
function fromDictionary(get: Get, name: string): string | undefined {
  const raw = get(name);
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return undefined;
    const value = (parsed as Record<string, unknown>).default;
    return typeof value === 'string' && value ? value : undefined;
  } catch {
    return undefined;
  }
}

function required(get: Get, dictionary: string, ...names: string[]): string {
  const value = fromDictionary(get, dictionary) ?? names.map((n) => get(n)).find((v) => !!v);
  if (!value) throw new Error(`missing env: ${[dictionary, ...names].join(' | ')}`);
  return value;
}

/** Reads the Edge Function environment. Errors name variables, never values. */
export function readServerEnv(get: Get = (n) => Deno.env.get(n)): ServerEnv {
  const supabaseUrl = get('SUPABASE_URL');
  if (!supabaseUrl) throw new Error('missing env: SUPABASE_URL');
  return {
    supabaseUrl,
    // New API keys first: the legacy anon/service_role keys are deprecated (ADR 0003).
    publishableKey: required(
      get,
      'SUPABASE_PUBLISHABLE_KEYS',
      'SUPABASE_PUBLISHABLE_KEY',
      'SUPABASE_ANON_KEY',
    ),
    secretKey: required(
      get,
      'SUPABASE_SECRET_KEYS',
      'SUPABASE_SECRET_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
    ),
    inviteBaseUrl: get('INVITE_BASE_URL')?.replace(/\/+$/, '') || null,
    expoAccessToken: get('EXPO_ACCESS_TOKEN') || null,
    sweepSecret: get('SWEEP_SECRET') || null,
  };
}
