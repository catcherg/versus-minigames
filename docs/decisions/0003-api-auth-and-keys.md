# 0003 · How the `api` Edge Function authenticates callers, and which API keys we use

- **Status:** Proposed
- **Date:** 2026-11-10
- **Deciders:** <teammates who approve the PR>
- **Roadmap sections affected:** §5 architecture (write path, API routes), §0.10 secrets. No change to the locked stack (§4), schema (§7) or rules (§8).

## Context

ADR 0001 left `[functions.api] verify_jwt = false` as a Phase 0 shortcut so `GET /api/health` could answer without a token. Phase 1 adds the first routes that act for a user (`POST /api/profile/claim`), so the question has to be settled.

1. **One function, three kinds of caller.** ROADMAP §5 wants a single `api` function. It holds a public route (`/health`), user routes, and from task 3.6 `/internal/sweep`, which `pg_cron` calls with the secret key and no user token. The platform's `verify_jwt` check is all-or-nothing per function, so it cannot fit all three.
2. **The key model is changing.** Supabase is replacing the legacy `anon` / `service_role` JWT keys with publishable / secret keys (`sb_publishable_…`, `sb_secret_…`) and deprecating the legacy ones around the end of 2026, which is our demo window. Its API-keys guide says functions must authorize API keys in their own code.
3. **What the local runtime provides** (observed with CLI 3.0.0, Edge Runtime 1.77.9, names only): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, plus `SUPABASE_INTERNAL_*` names we do not read. It does **not** set `SUPABASE_PUBLISHABLE_KEY(S)` or `SUPABASE_SECRET_KEY(S)`. `supabase status -o env` prints both the new keys (`PUBLISHABLE_KEY`, `SECRET_KEY`) and the legacy ones. What the hosted `dev` project provides is checked at the first deploy (task 0.4) and added here.
4. **Local tokens are HS256.** The local stack signs access tokens with a shared secret, while hosted projects can use asymmetric keys with a JWKS endpoint.

## Options considered

1. **`verify_jwt = true`, plus a second function for `/health`.** Pros: the platform rejects bad tokens before our code runs. Cons: breaks §5's single `api` function, and still does not cover `/internal/sweep`, which has no user token.
2. **`@supabase/server` (`withSupabase`).** Pros: Supabase's newest recommendation. Cons: its Hono integration changed shape twice in 2026, and it verifies only via JWKS, which the local HS256 stack does not offer. We already pin supabase-js 2.118.0 (ADR 0002). Revisit in a later ADR.
3. **Verify in code with supabase-js `auth.getClaims(token)` in a Hono middleware (chosen).** Pros: one function; works with asymmetric keys (verified locally against the cached JWKS) and symmetric keys (checked with the Auth server); no new dependency. Cons: the check is ours to keep attached to every route, so a test has to enforce it.

## Decision

1. **`verify_jwt = false` stays, permanently.** `requireUser` (`supabase/functions/api/middleware.ts`) reads `Authorization: Bearer <token>`, verifies it with `auth.getClaims`, and accepts it only when `role = 'authenticated'`, the user is not anonymous, and `sub` is present. The verified `sub` is the only source of the caller's id: no route reads a user id from the body.
2. **`GET /api/health` is the only public route.** A unit test walks the Hono route table and fails if any other route answers anything but `401` without a valid token (`app.test.ts`).
3. **New API keys first.** `readServerEnv` (`supabase/functions/_shared/env.ts`) reads `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS` (JSON, entry `default`), then `SUPABASE_SECRET_KEY` / `SUPABASE_PUBLISHABLE_KEY`, then the legacy `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_ANON_KEY`. Its errors name variables and never values.
4. **Errors never carry database text.** SQL functions raise `P0001` with an API error code as the message; `failureFromDb` passes known codes through and turns everything else into `internal`.

## Consequences

- Every new route attaches `requireUser(deps)` on the route itself. The route-table test catches one that forgets.
- An API key (publishable or secret) sent as a bearer token is rejected on user routes; an integration test covers this.
- `/internal/sweep` (task 3.6, added 2026-11-11) does not use `requireUser`: `pg_cron` has no user token. It has its own middleware, `requireSweepSecret` (`routes/internal.ts`), which accepts only the sweep secret (`SWEEP_SECRET`, ADR 0004), not the service key and not a user token, and refuses everyone when no secret is configured. The route-table test needs no exemption: without the secret the route answers `401` like every other route.
- The app sends the user's access token as `Authorization: Bearer …` to `api`, and its env var is named `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Phase 1 PR 3).
- Locally the function runs on the legacy key names (the third fallback), because the runtime sets nothing else. If Supabase removes them from the runtime, the first two fallbacks already cover the new names.
- With symmetric signing keys, every protected request costs one extra call to the Auth server. On a hosted project with asymmetric keys the check is local. Moving `dev` and `demo` to asymmetric keys is a dashboard step for a human.
- If the Auth server is unreachable, protected routes answer `401` or `500` and never run the handler (fail closed).
