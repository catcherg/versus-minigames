import { app } from './app.ts';

// Default-export fetch handler: the form the current Supabase Edge Functions docs use.
// Equivalent to Deno.serve(app.fetch), but importing this module never starts a server.
export default { fetch: app.fetch } satisfies Deno.ServeDefaultExport;
