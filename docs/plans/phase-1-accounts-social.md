# Phase 1 · Accounts & Social Graph: Implementation Plan

> **For agentic workers:** Execute this plan PR by PR (superpowers:executing-plans or superpowers:subagent-driven-development). Steps use checkbox (`- [ ]`) syntax. **Do not start any step until a teammate has approved this plan (ROADMAP §0.2).** Steps marked 🧑 **HUMAN** must be done by a person. The agent stops, says exactly what is needed, and waits. The agent never creates accounts, signs in to a service, enters credentials, or changes repo or dashboard settings.

**Goal:** People sign in with an emailed 6-digit code, claim a username, add friends by username or by an invite link shared from their phone, and get a push notification when someone sends them a friend request.

**Architecture:** One migration (`0001`) creates the five Phase 1 tables with RLS on every table, explicit grants, and service-role-only SQL write functions. The `api` Edge Function (Hono) verifies the caller's JWT in code (`/health` stays public), then calls exactly one SQL function per mutation. The app keeps the Supabase session in `expo-secure-store` (chunked), gates routes with Expo Router `Stack.Protected`, reads its own rows directly under RLS, and sends every write to `api`. Invite links are `https://<invite host>/i/<code>` universal/app links with a `versus://i/<code>` fallback, served by a static `web/` site.

**Tech stack:** supabase-js 2.118.0 (app and server) · Supabase CLI 3.0.0 · Edge Runtime v1.77.9 (Deno 2) · Hono 4.13.16 · Postgres 17 + pgTAP · Expo SDK 58 (expo-router 58.0.30, expo-secure-store ~58.0.2, expo-notifications from `expo install`) · TanStack Query 5 · Zustand 5 · Vitest 5.1.0 · Deno 2.9.8. Versions are from ADR 0002 unless a step says otherwise.

**Spec:** `ROADMAP.md` §0–§10, plus §11 Phase 1 (tasks 1.1–1.5), with §3, §5 (API routes), §7 (0001 migration, RLS table, SQL functions) and §8. `CLAUDE.md` is the quick reference. ADR 0001 (shared code) and ADR 0002 (versions) apply.

## Global constraints (ROADMAP §3 and the non-negotiables, applied to Phase 1)

- **No real money** (§3.1). Phase 1 adds no coins at all. `POST /profile/claim` creates the profile only; the 1,000-coin starter grant is added to that route in task 2.2.
- **Server-authoritative writes** (§3.2, §5). Clients never write `friendships` or `invites`. The only client writes in Phase 1 are a profile's own `display_name` / `avatar_url` and a user's own `push_tokens` rows, exactly as the §7 RLS table says.
- **RLS on every table** (§3.6). A pgTAP test fails if any table in `public` has RLS off. This guard also protects every later phase.
- **No secrets in git** (§0.10). The app reads `.env.local`; functions read `supabase secrets` / `supabase/functions/.env`. The secret (service-role) key never ships in the app.
- **TypeScript `strict: true`** everywhere (§3.14).
- **Distribution** stays dev builds, TestFlight internal and EAS internal (§3.12). Push and invite links are tested on those builds only.
- **Library APIs** come from the official docs for the pinned versions (§0.8). Each step cites the page it follows (see References).
- **ADR 0001 bridge and walker hygiene.** Server code imports game-core only through `supabase/functions/_shared/game-core.ts`. Never write a quoted relative module path after `import`/`export` in a comment or string inside function code; the CLI's import walker follows it.
- **Off-limits paths** (a teammate owns them): `scripts/`, `content/`, `docs/spec/`, `.github/pull_request_template.md`, `docs/decisions/0000-template.md` (use it, don't edit it). Nothing in this plan creates or edits them.
- **Two human reviewers** for any PR that touches RLS (§0.11): that is PR 1 here.
- Work only on feature branches. Never push to `main`.

### Repo facts that override the ROADMAP sketch

- Routes live in `apps/mobile/src/app/` (ADR 0002), and `@/` maps to `apps/mobile/src`.
- The Supabase CLI is a devDependency: always `pnpm exec supabase …`.
- The function uses `export default { fetch }` and Hono `basePath('/api')` (ADR 0001).
- pnpm 12 refuses packages published in the last 24 h. If `expo install` picks one, resolve to the previous patch and note it.
- CI jobs are `js`, `functions` and `db`. Branch protection requires those names; keep them.
- `chore/scaffold` already has `pnpm dev:api` (lean stack + `functions serve api`) and `pnpm dev:api:stop`, `apps/mobile/eas.json`, Sentry (`src/lib/sentry.ts`, `initSentry()` + `Sentry.wrap` in the root layout) and `metro.config.js`. Phase 1 edits to `src/app/_layout.tsx` must keep the Sentry init and wrap.
- The dev Mac has 8 GB of RAM. Start only the services a test needs (table below) and `pnpm dev:api:stop` when done.

## Definition of done for Phase 1 (ROADMAP §11 Phase 1 accept criteria)

1. **1.1** A new user signs in on the iOS simulator and the Android emulator with the 6-digit code from the email (Mailpit locally). The session survives an app restart, and sign-out returns to the sign-in screen. Evidence: screenshots in `docs/evidence/phase-1/`.
2. **1.2** pgTAP proves users can't update another user's profile, and usernames are unique and match `^[a-z0-9_]{3,20}$`.
3. **1.3** Deno API tests against local Supabase cover request → accept → remove, self-request rejected, and duplicate request idempotent.
4. **1.4** On two physical phones, an invite sent over iMessage or WhatsApp results in a friendship. 🧑
5. **1.5** A friend request triggers a push on the other phone. 🧑
6. CI (`js`, `functions`, `db`) is green on every Phase 1 PR, and `pnpm lint && pnpm typecheck && pnpm test`, `pnpm exec supabase test db` and `deno task test` / `deno task test:integration` pass locally.

## Dependencies on Phase 0 open items

| Phase 0 item | Blocks | Fallback |
|---|---|---|
| PR #5 (`chore/scaffold` → `main`; it now contains #6 CI, #8 the 0.3 spike and #9 the 0.7 prep) | Branching Phase 1 PRs off `main` | Until #5 merges, branch from `origin/chore/scaffold` and retarget to `main` afterwards |
| 0.1 Android emulator boot (Android Studio + JDK 17 + AVD) | 1.1 Android screenshot, emulator testing for every app PR | iOS simulator first; Android evidence added before Phase 1 is ticked |
| 0.4 hosted `dev` project, `supabase link`, first deploy | 1.4 and 1.5 physical-phone tests (phones can't reach a laptop's local stack reliably) | none: needed before the two-phone tests |
| 0.7 human steps: `eas init`, then paste the id into `EAS_PROJECT_ID_COMMITTED` in `app.config.ts` (it becomes `extra.eas.projectId`); dev builds on physical phones | 1.5 (`getExpoPushTokenAsync` needs the projectId), 1.4 (`assetlinks.json` needs the Android signing fingerprint from EAS) | Push registration is skipped with a dev warning when the projectId is missing, so PRs can merge before 0.7 |
| §14 #6 paid Apple Developer account | iOS universal links (Team ID in AASA), iOS push (APNs key) | Android App Links + Android push; on iOS the landing page's "Open in Versus" button uses the `versus://` scheme |

---

## Decisions this plan makes (reviewers: check these first)

| # | Decision | Why |
|---|---|---|
| D1 | `[functions.api] verify_jwt = false` stays **permanently**. The function verifies the caller itself with a Hono middleware that calls supabase-js `auth.getClaims(token)`. `GET /api/health` is the only public route; a unit test fails if any other route answers without a token. Recorded in **ADR 0003**. | The platform check is all-or-nothing per function, and §5 wants one `api` function that holds public `/health`, user routes and (Phase 3) `/internal/sweep`, which a cron calls with the secret key, not a user JWT. Supabase's API-keys guide says functions must authorize API keys in code anyway. `getClaims` verifies asymmetric JWTs locally via JWKS and falls back to an Auth-server check for symmetric (HS256) keys, so it works on the local stack and the hosted project. |
| D2 | Use the **new API keys** (publishable / secret). The server reads `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS` (JSON, key `default`), falling back to `SUPABASE_SECRET_KEY` / `SUPABASE_PUBLISHABLE_KEY`, then the legacy `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_ANON_KEY`. The app env var is renamed `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. | Supabase is deprecating the legacy `anon` / `service_role` JWT keys by the end of 2026, i.e. around our demo. |
| D3 | Rejected for now: `@supabase/server` (`withSupabase`). | Its Hono integration changed shape twice in 2026 (deprecated adapter → copied bridge file, needs 1.6.0+), `@supabase/middleware` 1.0 shipped on 2026-09-30, and it verifies only via JWKS. We already pin supabase-js 2.118.0. Revisit in a later ADR. |
| D4 | Session storage: a **chunked `expo-secure-store` adapter** (`src/lib/chunked-storage.ts`), with double-buffered slots so a crash mid-write never corrupts the stored session. No new dependencies. | ROADMAP 1.1 asks for a secure-store adapter. SDK 58's SecureStore enforces no size limit, but its docs warn that "some iOS releases refused values above roughly 2048 bytes", and a Supabase session (JWT + user object) is usually larger. Supabase's tutorial `LargeSecureStore` (AES key in SecureStore, encrypted blob in AsyncStorage) needs three more deps, including two native modules and `aes-js`, which is unmaintained and unauthenticated (CTR). Chunking keeps the refresh token in the Keychain/Keystore. |
| D5 | **Explicit grants** on every table and function, starting from `revoke all`. (See "Why explicit grants" in PR 1.) | Supabase is moving projects to "no Data API access without explicit grants" (CLI v2.106.0 made it the local default and scheduled the legacy flag's removal for 2026-10-30), while our CLI 3.0.0 template comment says an unset `auto_expose_new_tables` "falls back to `true`". We never depend on either default. |
| D6 | Every Phase 1 mutation is **one RPC to one service-role-only SQL function**: `claim_profile`, `request_friend`, `respond_friend`, `remove_friend`, `create_invite`, `accept_invite`. They raise `P0001` with an API error code as the message. | §5 write path ("calls one SQL function that writes everything in one transaction"). Concurrency edge cases (two people requesting each other at once) resolve inside one transaction, and pgTAP can test the rules without HTTP. |
| D7 | All Phase 1 SQL lives in `0001_games_profiles_social.sql`. It may be edited until it is first pushed to the hosted `dev` project (🧑 H6). After that it is frozen, and any fix is a new migration with the next free number (the ROADMAP's later file labels shift by one, noted in that phase's plan). | The CLI orders migrations by filename. `0001a`-style names aren't valid versions, and `00011_…` sorts before `0001_…`. |
| D8 | The app imports the API types from the server with `export type * from '…/supabase/functions/api/contract.ts'`. `contract.ts` holds types only, with no imports. | One source of truth for request/response shapes. Type-only re-exports are erased by Babel, so Metro never bundles server code. Fallback if tooling objects: a hand-kept mirror plus the Deno tests' exact-body assertions. |
| D9 | Integration tests call the Hono app in-process (`app.request`) against the local stack. A curl smoke through `functions serve` runs once per API PR. | Fast and debuggable; ADR 0001 already proved the runtime path. |

## Local services each test needs (8 GB RAM)

The existing `pnpm dev:api` excludes `gotrue`, `postgrest` and `mailpit`, which is right for Phase 0's `/health` check. Phase 1 needs all three: GoTrue for sign-in and JWT verification, PostgREST for every `rpc()` call and every RLS read, and Mailpit to read the emailed codes. **Proposal (added in PR 2):** keep `dev:api` unchanged and add two root scripts that share one exclusion list with CI:

```json
"dev:api:auth": "supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,logflare,vector,supavisor && supabase functions serve api",
"test:api:up": "supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor && supabase status -o env > supabase/functions/api/.env.test.local"
```

`dev:api:auth` serves `api` **without** `--no-verify-jwt`, so local runs use the real `config.toml` setting (`verify_jwt = false`, ADR 0003), the same as hosted. `test:api:up` skips the Edge Runtime (the integration tests call the app in process, D9) and writes the env file the tests read. `pnpm dev:api:stop` stops either one. Once nothing uses the lean stack any more (from PR 3 on, every app screen needs auth), the team can rename `dev:api:auth` to `dev:api` (Q15).

| Stack | Command (repo root) | Services | Used by |
|---|---|---|---|
| none | — | — | `pnpm test` (Vitest), `deno task test` (unit) |
| db-only | `pnpm exec supabase db start` | Postgres | `pnpm exec supabase test db` (pgTAP), CI `db` |
| health-only | `pnpm dev:api` (exists) | Postgres, Kong, Edge Runtime | Phase 0 `/health` and the debug screen only. Phase 1 auth tests can't run on it |
| api-test | `pnpm test:api:up` (new, PR 2) | Postgres, Kong, GoTrue, PostgREST, Mailpit | `deno task test:integration` (GoTrue to create users and verify JWTs, PostgREST for RPC, Mailpit for the OTP email test), CI `functions` |
| app-dev | `pnpm dev:api:auth` (new, PR 2; keep it running) | api-test + Edge Runtime | Running the app on simulator/emulator, curl smoke tests |

pgTAP runs against whichever stack is up. After a migration changes, run `pnpm exec supabase db reset` (re-applies migrations) before `pnpm exec supabase test db`. Mailpit's inbox is at `http://127.0.0.1:54324`.

---

## PR map and order

| Order | Branch | ROADMAP tasks | Workstream (§11.2) | Depends on | Reviewers |
|---|---|---|---|---|---|
| 0 | `docs/phase-1-plan` | this plan | — | — | 🧑 1 (approval gates everything) |
| 1 | `feat/db-social-schema` | 1.2 (DB), plus the SQL for 1.3, 1.4, 1.5 | A · Backend | PR 0 | 🧑 **2** (RLS) |
| 2 | `feat/api-auth-profile` | 1.1 (server: OTP email template), 1.2 (`POST /profile/claim`), API foundation, ADR 0003, CI | A · Backend | PR 1 | 1 |
| 3 | `feat/app-auth` | 1.1 (app: client, secure session, sign-in/verify, gating, sign-out) | B · App shell | PR 0 only (parallel with PR 1 and 2) | 1 |
| 4 | `feat/app-onboarding` | 1.2 (app: onboarding, tabs shell, profile screen) | B | PR 2, PR 3 | 1 |
| 5 | `feat/api-friends` | 1.3 (API) | A | PR 2 (parallel with PR 4) | 1 |
| 6 | `feat/app-friends` | 1.3 (app: Friends tab) | B | PR 4, PR 5 | 1 |
| 7 | `feat/invites` | 1.4 (API + app + `web/`) | A + B | PR 5, PR 6; 🧑 H7–H10 for the phone test | 1 |
| 8 | `feat/push` | 1.5 (API + app) | A + B | PR 5, PR 6; Phase 0.7; 🧑 H11–H13 for the phone test | 1 |

**Parallelism:** PR 1 (A) and PR 3 (B) start together right after approval. PR 5 (A) runs alongside PR 4 (B). PR 7 and PR 8 can run in parallel once PR 6 merges. Phase 2 (`0002_wallet_ledger.sql`) can start as soon as PR 1 merges, because it only needs `profiles`.

**Suggested calendar** (W1 ends Nov 10, W2 is Nov 11–17): approval Nov 8–9 · PR 1 + PR 3 Nov 9–10 · PR 2 Nov 10–11 · PR 4 + PR 5 Nov 11–12 · PR 6, 7, 8 Nov 12–14 · two-phone tests Nov 14–15, if 0.4, 0.7 and the domain are ready.

### Every PR's closing routine

- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm format:check`. Add `pnpm exec supabase test db` if SQL changed. Add `deno task lint && deno task check && deno task test` (and `deno task test:integration` with the api-test stack up) in `supabase/functions/api` if function code changed. Paste the output into the PR description.
- [ ] UI changes: simulator/emulator screenshots saved under `docs/evidence/phase-1/` and linked in the PR.
- [ ] Tick the task box(es) in `ROADMAP.md` §11 (only when the task's accept criterion is met) and set the Phase 1 status row to ◐, or ☑ at the end.
- [ ] Append a `PROMPT_LOG.md` entry (Appendix B).
- [ ] Update `CLAUDE.md` → **Current status** and **Commands**.
- [ ] Conventional Commit(s), push the branch, open the PR with the Appendix C checklist in the body.
- [ ] 🧑 **HUMAN:** review and merge (two reviewers for PR 1).

---

## Shared interfaces (used by several PRs)

### HTTP contract: `supabase/functions/api/contract.ts`

Types only, no imports, no runtime code (D8). PR 2 creates it with the profile types; PR 5 and PR 7 add theirs. The full Phase 1 version:

```ts
// HTTP contract of the `api` Edge Function. Types only: the app re-exports this file with
// `export type *`, so it must never contain runtime code or imports.

export type ApiErrorCode =
  | 'bad_request' // 400: body is not a JSON object, or a field has the wrong type
  | 'unauthorized' // 401: missing or invalid access token
  | 'profile_required' // 403: caller has not claimed a profile yet
  | 'not_recipient' // 403: only the person who received a request can answer it
  | 'not_found' // 404: unknown route
  | 'user_not_found' // 404
  | 'request_not_found' // 404
  | 'invite_not_found' // 404
  | 'username_taken' // 409
  | 'profile_exists' // 409: caller already claimed a different username
  | 'already_friends' // 409
  | 'invite_used' // 409
  | 'invite_expired' // 410
  | 'payload_too_large' // 413: body over 4,096 bytes (LIMITS.MAX_ACTION_BYTES)
  | 'invalid_username' // 422
  | 'invalid_display_name' // 422
  | 'self_request' // 422
  | 'own_invite' // 422
  | 'internal'; // 500: never carries database details

export type ApiErrorBody = { error: { code: ApiErrorCode; message: string } };

export type PublicProfile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

// POST /api/profile/claim
export type ClaimProfileRequest = { username: string; displayName?: string };
export type ClaimProfileResponse = { profile: PublicProfile };

// POST /api/friends/request · /respond · /remove
export type FriendRequestRequest = { username: string };
export type FriendRequestResponse = { friendId: string; status: 'pending' | 'accepted' };
export type FriendRespondRequest = { userId: string; accept: boolean };
export type FriendRespondResponse = { friendId: string; status: 'accepted' | 'declined' };
export type FriendRemoveRequest = { userId: string };
export type FriendRemoveResponse = { removed: boolean };

// POST /api/invites · /api/invites/accept
export type CreateInviteRequest = Record<string, never>; // Phase 3 (task 3.5) adds { gameId, stake }
export type CreateInviteResponse = { code: string; url: string; expiresAt: string };
export type AcceptInviteRequest = { code: string };
export type AcceptInviteResponse = { inviter: PublicProfile; status: 'accepted' };
```

All routes are `POST` with a JSON body, except `GET /api/health`. Success is `200` with the response type. Failure is the status in the comment above with an `ApiErrorBody`.

### SQL write functions (service role only, created in PR 1)

| Function | Returns | Raises (`P0001` message) |
|---|---|---|
| `claim_profile(p_user_id uuid, p_username text, p_display_name text default null)` | `public.profiles` | `invalid_username`, `invalid_display_name`, `username_taken`, `profile_exists` |
| `request_friend(p_requester uuid, p_username text)` | `jsonb {friend_id, status, created, requester_username}` | `profile_required`, `user_not_found`, `self_request` |
| `respond_friend(p_responder uuid, p_other uuid, p_accept boolean)` | `jsonb {friend_id, status}` | `request_not_found`, `not_recipient`, `already_friends` |
| `remove_friend(p_user uuid, p_other uuid)` | `jsonb {removed}` | — |
| `create_invite(p_inviter uuid, p_code text, p_expires_at timestamptz)` | `public.invites` | `profile_required` (a code collision is SQLSTATE `23505`; the api retries) |
| `accept_invite(p_user uuid, p_code text)` | `jsonb {inviter_id, status}` | `profile_required`, `invite_not_found`, `own_invite`, `invite_used`, `invite_expired` |

### Server dependencies: `supabase/functions/api/deps.ts`

```ts
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PushSender } from '../_shared/push.ts'; // added in PR 8

export interface AppDeps {
  /** Service-role client. Bypasses RLS: only ever act on the verified caller's id. */
  admin: SupabaseClient;
  /** Verified user id (JWT `sub`) for a valid, non-anonymous access token, else null. */
  verifyAccessToken(token: string): Promise<string | null>;
  /** e.g. https://<invite host>; null means links use the versus:// scheme (PR 7). */
  inviteBaseUrl: string | null;
  /** Injected for deterministic tests (PR 7: invite codes and expiry). */
  randomBytes(length: number): Uint8Array;
  now(): Date;
  /** Best-effort push; never throws (PR 8). */
  push: PushSender;
}

/** Hono env: `requireUser` sets `userId` for every protected route. */
export type ApiEnv = { Variables: { userId: string } };

export function createDepsFromEnv(): AppDeps; // reads _shared/env.ts; used only by index.ts
```

Each PR adds only the fields it uses. `api/testing/fakes.ts` (`fakeDeps(overrides)`) and `api/integration/stack.ts` (`depsFor(stack, overrides)`) are updated in the same PR.

---

## PR 1 · Migration 0001 + RLS + pgTAP (task 1.2 DB, plus the SQL for 1.3–1.5)

**Branch:** `feat/db-social-schema` · **Workstream A** · **Two human reviewers (RLS)**

**Files:**
- Create: `supabase/migrations/0001_games_profiles_social.sql`
- Create: `supabase/tests/database/010_social_schema.test.sql`
- Create: `supabase/tests/database/011_profiles_rls.test.sql`
- Create: `supabase/tests/database/012_friendships_invites_rls.test.sql`
- Create: `supabase/tests/database/013_push_tokens_rls.test.sql`
- Create: `supabase/tests/database/014_profile_friend_functions.test.sql`
- Create: `supabase/tests/database/015_invite_functions.test.sql`

**Interfaces:** Produces the tables from §7 and the six SQL functions in "Shared interfaces". Consumes nothing from earlier PRs.

**`games` seeding belongs to task 3.3, not Phase 1.** ROADMAP 3.3 says "seed the `games` rows (only `dev_tap` enabled at first)", and nothing in Phase 1 reads `games` (invites carry no game until 3.5). PR 1 creates the empty table only. Note for the Phase 3 plan: `games` rows are reference data the hosted project needs too, and `supabase db push` doesn't run `seed.sql`, so 3.3 should insert them in its migration rather than only in `seed.sql`.

### Why explicit grants (D5)

1. **Defaults differ and keep changing.** Supabase is moving projects to "new `public` tables aren't reachable by `anon` / `authenticated` / `service_role` without explicit grants": CLI v2.106.0 made that the local default, recommended explicit grants as "the durable migration path", and scheduled the legacy `auto_expose_new_tables` flag's removal for 2026-10-30. Yet our CLI 3.0.0 `config.toml` comment says an unset flag "falls back to `true`". Starting every table from `revoke all` makes local and hosted identical, whatever the default is today.
2. **Defense in depth.** RLS is one wall and privileges are a second. If a policy is wrong or RLS is switched off by mistake, a role that was never granted `INSERT` still can't insert.
3. **Column limits need grants.** "Own row: `display_name`, `avatar_url`" can't be expressed in RLS (policies are per row). A column-level `UPDATE` grant expresses it exactly, and any other column fails with `42501`. Supabase discourages column privileges for most apps because `select *` breaks, but we grant `SELECT` table-wide and limit only `UPDATE`, so that caveat doesn't apply.
4. **Functions are executable by `PUBLIC` by default** in Postgres, and Supabase's default privileges add `anon` / `authenticated`. Every function is revoked explicitly, then granted to `service_role` only.
5. **`service_role` is granted explicitly too**, because the new default no longer grants it. The SQL functions are `security invoker`, so they run with `service_role`'s privileges (it has `BYPASSRLS`).
6. **Testable.** `table_privs_are` / `column_privs_are` / `function_privs_are` pin the exact set, so a later migration can't widen it silently.

### Steps

- [ ] **Step 1: Write the schema test (fails: tables don't exist yet)**

`supabase/tests/database/010_social_schema.test.sql`:

```sql
-- Phase 1 schema: tables, constraints, RLS switch and privileges (ROADMAP §7, §3.6).
begin;
select plan(41);

-- 1–5
select has_table('public', t, format('table public.%s exists', t))
  from unnest(array['games', 'profiles', 'friendships', 'invites', 'push_tokens']) as t;

-- 6: §3.6 guard for this and every later migration.
select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity$$,
  'RLS is enabled on every table in public');

-- 7: every signed-in user can read every profile column, so a new column needs a privacy review.
select columns_are('public', 'profiles',
  array['id', 'username', 'display_name', 'avatar_url', 'rules_accepted_version', 'created_at'],
  'profiles has exactly the reviewed public columns');

-- 8–12: anon gets nothing.
select table_privs_are('public', t, 'anon', array[]::text[], format('anon has no privileges on %s', t))
  from unnest(array['games', 'profiles', 'friendships', 'invites', 'push_tokens']) as t;

-- 13–20: authenticated, exactly the §7 RLS table.
select table_privs_are('public', 'games', 'authenticated', array['SELECT'], 'authenticated: games read-only');
select table_privs_are('public', 'profiles', 'authenticated', array['SELECT'], 'authenticated: profiles SELECT (UPDATE is per column)');
select column_privs_are('public', 'profiles', 'display_name', 'authenticated', array['SELECT', 'UPDATE'], 'display_name is client-updatable');
select column_privs_are('public', 'profiles', 'avatar_url', 'authenticated', array['SELECT', 'UPDATE'], 'avatar_url is client-updatable');
select column_privs_are('public', 'profiles', 'username', 'authenticated', array['SELECT'], 'username is read-only for clients');
select table_privs_are('public', 'friendships', 'authenticated', array['SELECT'], 'authenticated: friendships read-only');
select table_privs_are('public', 'invites', 'authenticated', array['SELECT'], 'authenticated: invites read-only');
select table_privs_are('public', 'push_tokens', 'authenticated', array['DELETE', 'INSERT', 'SELECT'], 'authenticated: own push tokens');

-- 21: no non-extension function in public is executable by clients (allowlist grows in Phase 3).
select is_empty(
  $$select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and (has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute'))$$,
  'clients cannot execute any function in public');

-- 22–27: the api (service_role) can execute each write function.
select function_privs_are('public', 'claim_profile', array['uuid', 'text', 'text'], 'service_role', array['EXECUTE'], 'service_role executes claim_profile');
select function_privs_are('public', 'request_friend', array['uuid', 'text'], 'service_role', array['EXECUTE'], 'service_role executes request_friend');
select function_privs_are('public', 'respond_friend', array['uuid', 'uuid', 'boolean'], 'service_role', array['EXECUTE'], 'service_role executes respond_friend');
select function_privs_are('public', 'remove_friend', array['uuid', 'uuid'], 'service_role', array['EXECUTE'], 'service_role executes remove_friend');
select function_privs_are('public', 'create_invite', array['uuid', 'text', 'timestamp with time zone'], 'service_role', array['EXECUTE'], 'service_role executes create_invite');
select function_privs_are('public', 'accept_invite', array['uuid', 'text'], 'service_role', array['EXECUTE'], 'service_role executes accept_invite');

-- Fixtures for the constraint checks (run as the test runner, which owns the tables).
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
insert into public.profiles (id, username, display_name)
  values ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice');

-- 28–33: usernames (1.2 accept criterion).
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'alice', 'Al')$$, '23505', null, 'usernames are unique');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'Bob', 'Bob')$$, '23514', null, 'uppercase username rejected');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'bo', 'Bo')$$, '23514', null, 'username under 3 chars rejected');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'b2345678901234567890x', 'B')$$, '23514', null, 'username over 20 chars rejected');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'bob-1', 'Bob')$$, '23514', null, 'hyphen rejected');
select lives_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'bob_99', 'Bob')$$, 'valid username accepted');

-- 34–36: display_name and avatar_url.
select throws_ok($$update public.profiles set display_name = '   ' where username = 'alice'$$, '23514', null, 'blank display_name rejected');
select throws_ok($$update public.profiles set display_name = ' Alice' where username = 'alice'$$, '23514', null, 'untrimmed display_name rejected');
select throws_ok($$update public.profiles set avatar_url = 'http://x.test/a.png' where username = 'alice'$$, '23514', null, 'avatar_url must be https');

-- 37–39: friendships are stored once per pair, in canonical order.
select throws_ok($$insert into public.friendships (user_a, user_b, requested_by, status) values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'pending')$$, '23514', null, 'friendships must have user_a < user_b');
select throws_ok($$insert into public.friendships (user_a, user_b, requested_by, status) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'accepted')$$, '23514', null, 'accepted friendships need accepted_at');
select lives_ok($$insert into public.friendships (user_a, user_b, requested_by, status) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'pending')$$, 'canonical pending friendship accepted');

-- 40–41: invites.
select throws_ok($$insert into public.invites (code, inviter_id, expires_at) values ('ABCDEFGH', '11111111-1111-1111-1111-111111111111', now())$$, '23514', null, 'invite codes are lowercase alphanumeric');
select throws_ok($$insert into public.invites (code, inviter_id, stake, expires_at) values ('abcdefgh', '11111111-1111-1111-1111-111111111111', 50, now())$$, '23514', null, 'an invite stake needs a game');

select * from finish();
rollback;
```

Run: `pnpm exec supabase db start && pnpm exec supabase test db`. Expected: FAIL in `010_social_schema.test.sql` (`relation "public.profiles" does not exist` / `has_table` fails); `000_smoke` still passes.

- [ ] **Step 2: Write the RLS tests (fail for the same reason)**

`supabase/tests/database/011_profiles_rls.test.sql`:

```sql
-- 1.2 accept: users can't update another user's profile; clients write only display_name/avatar_url.
begin;
select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
insert into public.profiles (id, username, display_name) values
  ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'bob', 'Bob');

-- Act as Alice: the same role and claims PostgREST sets for her access token.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select results_eq($$select username from public.profiles order by username$$,
  $$values ('alice'::text), ('bob'::text)$$, 'signed-in users can read every profile');
select lives_ok($$update public.profiles set display_name = 'Alice A' where id = '11111111-1111-1111-1111-111111111111'$$,
  'can update own display_name');
select lives_ok($$update public.profiles set display_name = 'Hacked' where id = '22222222-2222-2222-2222-222222222222'$$,
  'updating another profile matches no rows (RLS)');
select throws_ok($$update public.profiles set username = 'alice2' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'cannot change own username');
select throws_ok($$update public.profiles set rules_accepted_version = 9 where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'cannot change own rules_accepted_version');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('33333333-3333-3333-3333-333333333333', 'carol', 'Carol')$$,
  '42501', null, 'cannot insert profiles (use POST /profile/claim)');
select throws_ok($$delete from public.profiles where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'cannot delete profiles');

reset role;
select is((select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'Bob',
  'Bob''s profile is unchanged');
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'Alice A',
  'Alice''s own update landed');

set local role anon;
select throws_ok($$select 1 from public.profiles$$, '42501', null, 'anon cannot read profiles');
reset role;

select * from finish();
rollback;
```

`supabase/tests/database/012_friendships_invites_rls.test.sql` (plan 10). Fixtures as postgres: auth users + profiles alice `1111…`, bob `2222…`, carol `3333…`; an accepted friendship alice–bob (`accepted_at = now()`); invites `aaaaaaaa23` (alice) and `bbbbbbbb23` (bob), `expires_at = now() + interval '1 day'`; a `games` row `('dev_tap', 'Tap')`. Then:

```sql
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select is_empty($$select 1 from public.friendships$$, 'a non-participant sees no friendships');                       -- 1

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select results_eq($$select user_a, user_b from public.friendships$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid)$$,
  'a participant sees their friendship');                                                                            -- 2
select throws_ok($$insert into public.friendships (user_a, user_b, requested_by, status) values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'pending')$$,
  '42501', null, 'clients cannot insert friendships');                                                               -- 3
select throws_ok($$update public.friendships set status = 'pending'$$, '42501', null, 'clients cannot update friendships'); -- 4
select throws_ok($$delete from public.friendships$$, '42501', null, 'clients cannot delete friendships');            -- 5
select results_eq($$select code from public.invites$$, $$values ('aaaaaaaa23'::text)$$, 'users see only their own invites'); -- 6
select throws_ok($$insert into public.invites (code, inviter_id, expires_at) values ('cccccccc23', '11111111-1111-1111-1111-111111111111', now())$$,
  '42501', null, 'clients cannot create invites directly');                                                          -- 7
select throws_ok($$update public.invites set used_by = '11111111-1111-1111-1111-111111111111'$$, '42501', null, 'clients cannot update invites'); -- 8
select results_eq($$select id from public.games$$, $$values ('dev_tap'::text)$$, 'signed-in users can read games');  -- 9
select throws_ok($$insert into public.games (id, name) values ('x', 'X')$$, '42501', null, 'clients cannot write games'); -- 10
reset role;
```

`supabase/tests/database/013_push_tokens_rls.test.sql` (plan 9). Fixtures: alice and bob with profiles. Then:

```sql
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select lives_ok($$insert into public.push_tokens (user_id, token, platform) values ('11111111-1111-1111-1111-111111111111', 'ExponentPushToken[aaa]', 'ios')$$, 'own token insert');            -- 1
select throws_ok($$insert into public.push_tokens (user_id, token, platform) values ('22222222-2222-2222-2222-222222222222', 'ExponentPushToken[bbb]', 'ios')$$, '42501', null, 'cannot insert a token for someone else'); -- 2
select throws_ok($$update public.push_tokens set platform = 'android'$$, '42501', null, 'clients cannot update tokens');                                                                         -- 3
select throws_ok($$insert into public.push_tokens (user_id, token, platform) values ('11111111-1111-1111-1111-111111111111', 'not-a-token', 'ios')$$, '23514', null, 'token format is checked'); -- 4

-- Bob signs in on Alice's phone: the device token must move to Bob.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select lives_ok($$insert into public.push_tokens (user_id, token, platform) values ('22222222-2222-2222-2222-222222222222', 'ExponentPushToken[aaa]', 'ios')$$, 'bob registers the same device token'); -- 5
select results_eq($$select user_id from public.push_tokens$$, $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$, 'bob sees only his own row');                           -- 6
reset role;
select results_eq($$select user_id from public.push_tokens where token = 'ExponentPushToken[aaa]'$$,
  $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$, 'the token now belongs only to bob (take-over trigger)');                                                                   -- 7
set local role authenticated;
select lives_ok($$delete from public.push_tokens where token = 'ExponentPushToken[aaa]'$$, 'own delete');                                                                                     -- 8
reset role;
select is_empty($$select 1 from public.push_tokens$$, 'the row is gone');                                                                                                                     -- 9
```

Run `pnpm exec supabase test db`. Expected: FAIL in 010–013.

- [ ] **Step 3: Write the function tests (fail: functions don't exist)**

`supabase/tests/database/014_profile_friend_functions.test.sql`:

```sql
begin;
select plan(28);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carol@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'dave@example.com'); -- dave never claims a profile

-- 1–2: clients can't call the write functions directly.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok($$select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice')$$, '42501', null, 'authenticated cannot execute claim_profile');
select throws_ok($$select public.request_friend('11111111-1111-1111-1111-111111111111', 'bob')$$, '42501', null, 'authenticated cannot execute request_friend');
reset role;

set local role service_role;
-- 3–11: claim_profile
select is((public.claim_profile('11111111-1111-1111-1111-111111111111', '  Alice ')).username, 'alice', 'claim trims and lowercases the username');
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'alice', 'display_name defaults to the username');
select is((public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', 'Ignored')).display_name, 'alice', 'repeating the same claim is idempotent');
select throws_ok($$select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice2')$$, 'P0001', 'profile_exists', 'a second, different claim is rejected');
select throws_ok($$select public.claim_profile('22222222-2222-2222-2222-222222222222', 'alice')$$, 'P0001', 'username_taken', 'taken username');
select throws_ok($$select public.claim_profile('22222222-2222-2222-2222-222222222222', 'b!')$$, 'P0001', 'invalid_username', 'invalid username');
select throws_ok($$select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', repeat('x', 41))$$, 'P0001', 'invalid_display_name', 'display name over 40 chars');
select lives_ok($$select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', 'Bob')$$, 'bob claims');
select lives_ok($$select public.claim_profile('33333333-3333-3333-3333-333333333333', 'carol', 'Carol')$$, 'carol claims');

-- 12–19: request_friend
select is(public.request_friend('22222222-2222-2222-2222-222222222222', 'alice'),
  '{"friend_id":"11111111-1111-1111-1111-111111111111","status":"pending","created":true,"requester_username":"bob"}'::jsonb,
  'bob → alice creates a pending request');
select results_eq($$select user_a, user_b, requested_by from public.friendships$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, '22222222-2222-2222-2222-222222222222'::uuid)$$,
  'stored as user_a < user_b, requested_by = bob');
select is(public.request_friend('22222222-2222-2222-2222-222222222222', 'alice') ->> 'created', 'false', 'repeating the request is idempotent');
select is((select count(*)::int from public.friendships), 1, 'still exactly one row');
select is(public.request_friend('11111111-1111-1111-1111-111111111111', 'bob') ->> 'status', 'accepted', 'alice requesting bob back accepts his pending request');
select throws_ok($$select public.request_friend('11111111-1111-1111-1111-111111111111', 'ALICE')$$, 'P0001', 'self_request', 'self request');
select throws_ok($$select public.request_friend('11111111-1111-1111-1111-111111111111', 'nobody')$$, 'P0001', 'user_not_found', 'unknown username');
select throws_ok($$select public.request_friend('44444444-4444-4444-4444-444444444444', 'alice')$$, 'P0001', 'profile_required', 'caller without a profile');

-- 20–26: respond_friend
select lives_ok($$select public.request_friend('33333333-3333-3333-3333-333333333333', 'alice')$$, 'carol → alice pending');
select throws_ok($$select public.respond_friend('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', true)$$, 'P0001', 'not_recipient', 'the requester cannot accept their own request');
select is(public.respond_friend('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', false) ->> 'status', 'declined', 'alice declines carol');
select is((select count(*)::int from public.friendships where '33333333-3333-3333-3333-333333333333' in (user_a, user_b)), 0, 'declining deletes the row');
select throws_ok($$select public.respond_friend('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', true)$$, 'P0001', 'request_not_found', 'nothing left to answer');
select is(public.respond_friend('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', true) ->> 'status', 'accepted', 'accepting an accepted friendship is idempotent');
select throws_ok($$select public.respond_friend('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', false)$$, 'P0001', 'already_friends', 'cannot decline an accepted friendship');

-- 27–28: remove_friend
select is(public.remove_friend('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111'), '{"removed": true}'::jsonb, 'either side can remove');
select is(public.remove_friend('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111'), '{"removed": false}'::jsonb, 'removing again is a no-op');

reset role;
select * from finish();
rollback;
```

`supabase/tests/database/015_invite_functions.test.sql` (plan 15). Fixtures as postgres: auth users alice/bob/carol/dave, profiles for alice/bob/carol. Then as `service_role`:

```sql
select is((public.create_invite('11111111-1111-1111-1111-111111111111', 'abcdefgh23', now() + interval '7 days')).inviter_id,
  '11111111-1111-1111-1111-111111111111'::uuid, 'alice creates an invite');                                                       -- 1
select throws_ok($$select public.create_invite('44444444-4444-4444-4444-444444444444', 'zzzzzzzz23', now() + interval '1 day')$$, 'P0001', 'profile_required', 'no profile, no invite'); -- 2
select throws_ok($$select public.create_invite('11111111-1111-1111-1111-111111111111', 'abcdefgh23', now() + interval '1 day')$$, '23505', null, 'a code collision is a unique violation (the api retries)'); -- 3
select throws_ok($$select public.accept_invite('11111111-1111-1111-1111-111111111111', 'abcdefgh23')$$, 'P0001', 'own_invite', 'cannot accept your own invite'); -- 4
select throws_ok($$select public.accept_invite('22222222-2222-2222-2222-222222222222', 'nope0000')$$, 'P0001', 'invite_not_found', 'unknown code'); -- 5
select is(public.accept_invite('22222222-2222-2222-2222-222222222222', ' ABCDEFGH23 ') ->> 'status', 'accepted', 'bob accepts (code trimmed and lowercased)'); -- 6
select results_eq($$select status, requested_by from public.friendships where user_a = '11111111-1111-1111-1111-111111111111' and user_b = '22222222-2222-2222-2222-222222222222'$$,
  $$values ('accepted'::text, '11111111-1111-1111-1111-111111111111'::uuid)$$, 'accepted friendship, requested_by = inviter'); -- 7
select is((select used_by from public.invites where code = 'abcdefgh23'), '22222222-2222-2222-2222-222222222222'::uuid, 'invite marked used by bob'); -- 8
select is(public.accept_invite('22222222-2222-2222-2222-222222222222', 'abcdefgh23') ->> 'status', 'accepted', 'accepting again is idempotent'); -- 9
select throws_ok($$select public.accept_invite('33333333-3333-3333-3333-333333333333', 'abcdefgh23')$$, 'P0001', 'invite_used', 'single use'); -- 10
select lives_ok($$select public.create_invite('11111111-1111-1111-1111-111111111111', 'expired0023', now() - interval '1 second')$$, 'expired invite fixture'); -- 11
select throws_ok($$select public.accept_invite('33333333-3333-3333-3333-333333333333', 'expired0023')$$, 'P0001', 'invite_expired', 'expired invite'); -- 12
select lives_ok($$select public.request_friend('33333333-3333-3333-3333-333333333333', 'alice')$$, 'carol → alice pending'); -- 13
select lives_ok($$select public.create_invite('11111111-1111-1111-1111-111111111111', 'upgrade0023', now() + interval '1 day')$$, 'second invite'); -- 14
select is(public.accept_invite('33333333-3333-3333-3333-333333333333', 'upgrade0023') ->> 'status', 'accepted', 'accepting an invite upgrades a pending request'); -- 15
```

Run `pnpm exec supabase test db`. Expected: FAIL in 010–015; `000_smoke` passes.

- [ ] **Step 4: Write the migration**

`supabase/migrations/0001_games_profiles_social.sql`:

```sql
-- 0001 · Phase 1: games, profiles, friendships, invites, push_tokens (ROADMAP §7, tasks 1.2–1.5).
-- RLS is on for every table. Privileges start from nothing and are granted explicitly, so the
-- result doesn't depend on Supabase's default privileges or [api].auto_expose_new_tables.
-- Clients write only their own profile's display_name/avatar_url and their own push_tokens.
-- Everything else goes through the service-role-only functions at the bottom, called by `api`.
-- Functions report rule violations as SQLSTATE P0001 with an api error code as the message.

-- ------------------------------------------------------------------ tables

create table public.games (
  id             text primary key,          -- 'dev_tap' | 'darts' | 'trivia' | 'word_race' | 'pool'
  name           text not null,
  enabled        boolean not null default false,
  dev_only       boolean not null default false,
  supports_live  boolean not null default false,
  rules_version  int  not null default 1,
  min_stake      int  not null default 10,
  max_stake      int  not null default 500
);

create table public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  username               text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name           text not null check (
                           char_length(display_name) between 1 and 40
                           and display_name = btrim(display_name)
                           and display_name !~ '[[:cntrl:]]'),
  avatar_url             text check (
                           avatar_url is null
                           or (char_length(avatar_url) <= 512 and avatar_url ~ '^https://')),
  rules_accepted_version int,
  created_at             timestamptz not null default now()
);

create table public.friendships (
  user_a       uuid not null references public.profiles(id) on delete cascade,
  user_b       uuid not null references public.profiles(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  status       text not null check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),                                  -- one row per pair, canonical order
  check (requested_by in (user_a, user_b)),
  check ((status = 'accepted') = (accepted_at is not null))
);
create index friendships_user_b_idx on public.friendships (user_b);

create table public.invites (
  code        text primary key check (code ~ '^[0-9a-z]{8,32}$'),   -- 8+ chars, unguessable
  inviter_id  uuid not null references public.profiles(id) on delete cascade,
  game_id     text references public.games(id),                    -- challenge attached (task 3.5)
  stake       int check (stake is null or (stake > 0 and stake % 5 = 0)),
  expires_at  timestamptz not null,
  used_by     uuid references public.profiles(id),
  used_at     timestamptz,
  created_at  timestamptz not null default now(),
  check ((game_id is null) = (stake is null)),
  check ((used_by is null) = (used_at is null)),
  check (used_by is null or used_by <> inviter_id)
);
create index invites_inviter_id_idx on public.invites (inviter_id);

create table public.push_tokens (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  token      text not null check (
               char_length(token) <= 255 and token ~ '^Expo(nent)?PushToken\[.+\]$'),
  platform   text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);
create index push_tokens_token_idx on public.push_tokens (token);

-- ------------------------------------------------------------------ row-level security

alter table public.games       enable row level security;
alter table public.profiles    enable row level security;
alter table public.friendships enable row level security;
alter table public.invites     enable row level security;
alter table public.push_tokens enable row level security;

create policy games_read on public.games
  for select to authenticated using (true);

create policy profiles_read on public.profiles
  for select to authenticated using (true);
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy friendships_read_own on public.friendships
  for select to authenticated using ((select auth.uid()) in (user_a, user_b));

create policy invites_read_own on public.invites
  for select to authenticated using (inviter_id = (select auth.uid()));

create policy push_tokens_read_own on public.push_tokens
  for select to authenticated using (user_id = (select auth.uid()));
create policy push_tokens_insert_own on public.push_tokens
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy push_tokens_delete_own on public.push_tokens
  for delete to authenticated using (user_id = (select auth.uid()));

-- ------------------------------------------------------------------ privileges

revoke all on table public.games, public.profiles, public.friendships, public.invites, public.push_tokens
  from public, anon, authenticated, service_role;

-- Clients (authenticated). anon gets nothing.
grant select on table public.games, public.profiles, public.friendships, public.invites to authenticated;
grant update (display_name, avatar_url) on table public.profiles to authenticated;
grant select, insert, delete on table public.push_tokens to authenticated;

-- The api Edge Function (service_role, BYPASSRLS), via the functions below and _shared/push.ts.
grant select on table public.games to service_role;
grant select, insert, update, delete
  on table public.profiles, public.friendships, public.invites, public.push_tokens to service_role;

-- ------------------------------------------------------------------ push token take-over
-- A device token belongs to whoever registered it last, so pushes for a signed-out user never
-- reach the next person who signs in on that phone.

create function public.push_tokens_take_over() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_tokens where token = new.token and user_id <> new.user_id;
  return new;
end;
$$;
revoke execute on function public.push_tokens_take_over() from public, anon, authenticated, service_role;

create trigger push_tokens_take_over
  before insert on public.push_tokens
  for each row execute function public.push_tokens_take_over();

-- ------------------------------------------------------------------ write functions (api only)

create function public.claim_profile(p_user_id uuid, p_username text, p_display_name text default null)
returns public.profiles
language plpgsql set search_path = '' as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_display  text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_row      public.profiles;
begin
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception using errcode = 'P0001', message = 'invalid_username';
  end if;
  v_display := coalesce(v_display, v_username);
  if char_length(v_display) > 40 or v_display ~ '[[:cntrl:]]' then
    raise exception using errcode = 'P0001', message = 'invalid_display_name';
  end if;

  select * into v_row from public.profiles where id = p_user_id;
  if found then
    if v_row.username = v_username then return v_row; end if;   -- a retried claim
    raise exception using errcode = 'P0001', message = 'profile_exists';
  end if;

  begin
    insert into public.profiles (id, username, display_name)
    values (p_user_id, v_username, v_display)
    returning * into v_row;
  exception when unique_violation then
    -- Either a concurrent identical claim by the same user, or someone else owns the name.
    select * into v_row from public.profiles where id = p_user_id;
    if found and v_row.username = v_username then return v_row; end if;
    if found then raise exception using errcode = 'P0001', message = 'profile_exists'; end if;
    raise exception using errcode = 'P0001', message = 'username_taken';
  end;
  return v_row;
end;
$$;

create function public.request_friend(p_requester uuid, p_username text)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_me     public.profiles;
  v_target uuid;
  v_a      uuid;
  v_b      uuid;
  v_row    public.friendships;
begin
  select * into v_me from public.profiles where id = p_requester;
  if not found then raise exception using errcode = 'P0001', message = 'profile_required'; end if;

  select id into v_target from public.profiles where username = lower(btrim(coalesce(p_username, '')));
  if v_target is null then raise exception using errcode = 'P0001', message = 'user_not_found'; end if;
  if v_target = p_requester then raise exception using errcode = 'P0001', message = 'self_request'; end if;

  v_a := least(p_requester, v_target);
  v_b := greatest(p_requester, v_target);

  insert into public.friendships (user_a, user_b, requested_by, status)
  values (v_a, v_b, p_requester, 'pending')
  on conflict (user_a, user_b) do nothing;
  if found then
    return jsonb_build_object('friend_id', v_target, 'status', 'pending', 'created', true,
                              'requester_username', v_me.username);
  end if;

  select * into v_row from public.friendships where user_a = v_a and user_b = v_b for update;
  if v_row.status = 'pending' and v_row.requested_by = v_target then
    -- They had already asked us: asking back means yes.
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = v_a and user_b = v_b;
    return jsonb_build_object('friend_id', v_target, 'status', 'accepted', 'created', false,
                              'requester_username', v_me.username);
  end if;
  return jsonb_build_object('friend_id', v_target, 'status', v_row.status, 'created', false,
                            'requester_username', v_me.username);
end;
$$;

create function public.respond_friend(p_responder uuid, p_other uuid, p_accept boolean)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_row public.friendships;
begin
  select * into v_row from public.friendships
   where user_a = least(p_responder, p_other) and user_b = greatest(p_responder, p_other)
   for update;
  if not found then raise exception using errcode = 'P0001', message = 'request_not_found'; end if;

  if v_row.status = 'accepted' then
    if p_accept then return jsonb_build_object('friend_id', p_other, 'status', 'accepted'); end if;
    raise exception using errcode = 'P0001', message = 'already_friends';
  end if;
  if v_row.requested_by = p_responder then
    raise exception using errcode = 'P0001', message = 'not_recipient';
  end if;

  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = v_row.user_a and user_b = v_row.user_b;
    return jsonb_build_object('friend_id', p_other, 'status', 'accepted');
  end if;
  delete from public.friendships where user_a = v_row.user_a and user_b = v_row.user_b;
  return jsonb_build_object('friend_id', p_other, 'status', 'declined');
end;
$$;

create function public.remove_friend(p_user uuid, p_other uuid)
returns jsonb
language plpgsql set search_path = '' as $$
begin
  delete from public.friendships
   where user_a = least(p_user, p_other) and user_b = greatest(p_user, p_other);
  return jsonb_build_object('removed', found);
end;
$$;

create function public.create_invite(p_inviter uuid, p_code text, p_expires_at timestamptz)
returns public.invites
language plpgsql set search_path = '' as $$
declare
  v_row public.invites;
begin
  if not exists (select 1 from public.profiles where id = p_inviter) then
    raise exception using errcode = 'P0001', message = 'profile_required';
  end if;
  insert into public.invites (code, inviter_id, expires_at)
  values (p_code, p_inviter, p_expires_at)
  returning * into v_row;
  return v_row;
end;
$$;

create function public.accept_invite(p_user uuid, p_code text)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_inv public.invites;
begin
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception using errcode = 'P0001', message = 'profile_required';
  end if;
  select * into v_inv from public.invites where code = lower(btrim(coalesce(p_code, ''))) for update;
  if not found then raise exception using errcode = 'P0001', message = 'invite_not_found'; end if;
  if v_inv.inviter_id = p_user then raise exception using errcode = 'P0001', message = 'own_invite'; end if;
  if v_inv.used_by is not null then
    if v_inv.used_by = p_user then
      return jsonb_build_object('inviter_id', v_inv.inviter_id, 'status', 'accepted');
    end if;
    raise exception using errcode = 'P0001', message = 'invite_used';
  end if;
  if v_inv.expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'invite_expired';
  end if;

  insert into public.friendships (user_a, user_b, requested_by, status, accepted_at)
  values (least(p_user, v_inv.inviter_id), greatest(p_user, v_inv.inviter_id),
          v_inv.inviter_id, 'accepted', now())
  on conflict (user_a, user_b) do update
    set status = 'accepted', accepted_at = coalesce(public.friendships.accepted_at, now());
  update public.invites set used_by = p_user, used_at = now() where code = v_inv.code;
  return jsonb_build_object('inviter_id', v_inv.inviter_id, 'status', 'accepted');
end;
$$;

revoke execute on function
  public.claim_profile(uuid, text, text),
  public.request_friend(uuid, text),
  public.respond_friend(uuid, uuid, boolean),
  public.remove_friend(uuid, uuid),
  public.create_invite(uuid, text, timestamptz),
  public.accept_invite(uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.claim_profile(uuid, text, text),
  public.request_friend(uuid, text),
  public.respond_friend(uuid, uuid, boolean),
  public.remove_friend(uuid, uuid),
  public.create_invite(uuid, text, timestamptz),
  public.accept_invite(uuid, text)
  to service_role;
```

- [ ] **Step 5: Apply and run**

```bash
pnpm exec supabase migration list --local   # expect version 0001 listed as local
pnpm exec supabase db reset                 # applies 0001; "No seed file" warning is expected
pnpm exec supabase test db
```

Expected: `All tests successful.` with 7 files (000 and 010–015) and 114 tests (1 + 41 + 10 + 10 + 9 + 28 + 15). If the CLI rejects the `0001_` version format, rename to `20261108000001_games_profiles_social.sql`, record that in the PR, and use timestamps for every later migration.

- [ ] **Step 6: Prove it in the CI configuration.** On a fresh db-only stack (this deletes local data volumes only):

```bash
pnpm exec supabase stop --no-backup
pnpm exec supabase db start
pnpm exec supabase test db
```

Expected: the same pass. This mirrors the CI `db` job, which starts Postgres only, and proves `auth.users` exists without GoTrue running. If it doesn't, change the CI `db` job to `pnpm exec supabase start -x` everything except `gotrue` (and note it in the PR).

- [ ] **Step 7: Negative checks** (record in the PR, then revert each one):
  1. Comment out `alter table public.invites enable row level security;` → `db reset` → `test db` fails on "RLS is enabled on every table in public".
  2. Change `grant update (display_name, avatar_url)` to `grant update` → test 11.4 ("cannot change own username") fails.

- [ ] **Step 8: Closing routine.** Commits: `test: add pgtap tests for phase 1 schema, rls and social functions`, then `feat: add migration 0001 with games, profiles, friendships, invites and push tokens`. 🧑 **Two reviewers.** Tick nothing yet (1.2 also needs the claim route and onboarding).

---

## PR 2 · API foundation, auth config, `POST /profile/claim`, ADR 0003 (tasks 1.1 server, 1.2 API)

**Branch:** `feat/api-auth-profile` · **Workstream A** · depends on PR 1

**Files:**
- Modify: `supabase/config.toml` (`[functions.api]` comment; `[auth.email.template.magic_link]`, `[auth.email.template.confirmation]`; `[auth.rate_limit] email_sent`)
- Create: `supabase/templates/otp-code.html`
- Create: `supabase/functions/_shared/env.ts`, `supabase/functions/_shared/supabase.ts`
- Create: `supabase/functions/api/contract.ts`, `errors.ts`, `deps.ts`, `middleware.ts`, `routes/profile.ts`
- Modify: `supabase/functions/api/app.ts` (`createApp(deps)`), `index.ts`, `app.test.ts`, `deno.json`, `deno.lock`
- Create: `supabase/functions/api/testing/fakes.ts`, `env.test.ts`, `errors.test.ts`
- Create: `supabase/functions/api/integration/stack.ts`, `integration/profile.test.ts`, `integration/auth-otp.test.ts`
- Modify: `.github/workflows/ci.yml` (the `functions` job only; job names unchanged)
- Modify: root `package.json` (add `dev:api:auth` and `test:api:up`, see "Local services"), `CLAUDE.md` → Commands
- Create: `docs/decisions/0003-api-auth-and-keys.md`

**Interfaces:**
- Consumes: `claim_profile` (PR 1).
- Produces: `createApp(deps: AppDeps)` and `type ApiApp = ReturnType<typeof createApp>`; `requireUser(deps): MiddlewareHandler<ApiEnv>`; `readJsonObject(c): Promise<Record<string, unknown>>`; `ApiFailure`, `ERROR_STATUS`, `failureFromDb(error)`; `readServerEnv(get?): ServerEnv`; `createAdminClient(env)`, `createAccessTokenVerifier(env)`; the profile part of `contract.ts`; the integration helpers `readStack`, `depsFor`, `createTestUser`, `claimProfile`, `call`, `userClient`; Deno tasks `test` and `test:integration`.

### Steps

- [ ] **Step 1: OTP email template (1.1 server side).** Supabase sends the Magic Link template for existing users and, depending on the confirmation settings, the Confirm signup template for new users. Both must show the code, not a link.

`supabase/templates/otp-code.html`:

```html
<h2>Your Versus code</h2>
<p>Enter this code in the Versus app to sign in:</p>
<p style="font-size: 28px; font-weight: 700; letter-spacing: 4px">{{ .Token }}</p>
<p>It expires in 1 hour. If you didn't ask for it, you can ignore this email.</p>
```

`supabase/config.toml` additions (paths are relative to the repo root, as in the CLI's own template comments):

```toml
[auth.email.template.magic_link]
subject = "Your Versus sign-in code"
content_path = "./supabase/templates/otp-code.html"

[auth.email.template.confirmation]
subject = "Your Versus sign-up code"
content_path = "./supabase/templates/otp-code.html"
```

Raise the local email rate limit so the OTP test and manual testing don't hit 2 emails per hour (local only; hosted limits are set in the dashboard, 🧑 H5): `[auth.rate_limit] email_sent = 100`. Keep `otp_length = 6` and `otp_expiry = 3600`.

Replace the `[functions.api]` comment:

```toml
# The single `api` Edge Function (ROADMAP §5). verify_jwt stays false: the function verifies callers
# itself (ADR 0003). GET /api/health is public; every other route requires a user access token.
[functions.api]
enabled = true
verify_jwt = false
```

- [ ] **Step 2: Unit tests first (no stack).** Update `app.test.ts` to build the app with fakes, and add new cases:

```ts
import { assert, assertEquals } from '@std/assert';
import { createApp } from './app.ts';
import { API_VERSION } from './version.ts';
import { GAME_CORE_VERSION } from '../_shared/game-core.ts';
import { fakeDeps } from './testing/fakes.ts';

Deno.test('GET /api/health is public and returns versions', async () => {
  const res = await createApp(fakeDeps()).request('/api/health');
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { status: 'ok', api: API_VERSION, gameCore: GAME_CORE_VERSION });
});

Deno.test('unknown route under /api returns 404 not_found', async () => {
  const res = await createApp(fakeDeps()).request('/api/does-not-exist');
  assertEquals(res.status, 404);
  assertEquals((await res.json()).error.code, 'not_found');
});

Deno.test('every route except GET /api/health requires a bearer token', async () => {
  const app = createApp(fakeDeps({ verifyAccessToken: () => Promise.resolve(null) }));
  const routes = app.routes.filter(
    (r) => r.method !== 'ALL' && !(r.method === 'GET' && r.path.startsWith('/api/health')),
  );
  assert(routes.length > 0);
  for (const r of routes) {
    const path = r.path.replaceAll(/:\w+/g, crypto.randomUUID());
    for (const auth of [undefined, 'Bearer not-a-jwt']) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth) headers.Authorization = auth;
      const res = await app.request(path, { method: r.method, headers, body: '{}' });
      assertEquals(res.status, 401, `${r.method} ${r.path} with ${auth ?? 'no token'}`);
      await res.body?.cancel();
    }
  }
});

Deno.test('malformed JSON is 400 bad_request', async () => {
  const app = createApp(fakeDeps({ verifyAccessToken: () => Promise.resolve(crypto.randomUUID()) }));
  const res = await app.request('/api/profile/claim', {
    method: 'POST',
    headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
    body: '{not json',
  });
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error.code, 'bad_request');
});

Deno.test('bodies over 4,096 bytes are 413 payload_too_large', async () => {
  const app = createApp(fakeDeps({ verifyAccessToken: () => Promise.resolve(crypto.randomUUID()) }));
  const res = await app.request('/api/profile/claim', {
    method: 'POST',
    headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'x'.repeat(5_000) }),
  });
  assertEquals(res.status, 413);
  assertEquals((await res.json()).error.code, 'payload_too_large');
});
```

`errors.test.ts`: `failureFromDb({ code: 'P0001', message: 'username_taken' })` → `code 'username_taken'`, status 409; `{ code: 'P0001', message: 'something_else' }` → `internal`; `{ code: '23503', message: 'insert … violates foreign key …' }` → `internal`, and the failure's message doesn't contain the database text. A table-driven test asserts `ERROR_STATUS` has exactly the statuses listed in `contract.ts`.

`env.test.ts` (imports `../_shared/env.ts`, passes a fake getter):
- prefers `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS` (`{"default":"sb_secret_x"}`) over the singular and legacy names;
- falls back to `SUPABASE_SECRET_KEY`, then `SUPABASE_SERVICE_ROLE_KEY` (same for publishable/anon);
- throws `Error('missing env: SUPABASE_URL')` naming variables only. The test asserts that no value appears in the message;
- `INVITE_BASE_URL` absent → `inviteBaseUrl: null`; present with a trailing slash → stripped.

Change `deno.json` tasks and imports:

```json
{
  "imports": {
    "hono": "npm:hono@4.13.16",
    "hono/": "npm:/hono@4.13.16/",
    "@std/assert": "jsr:@std/assert@1.0.19",
    "@supabase/supabase-js": "npm:@supabase/supabase-js@2.118.0"
  },
  "tasks": {
    "test": "deno test --allow-read --allow-env --allow-net --ignore=integration",
    "test:integration": "deno test --allow-read --allow-env --allow-net --env-file=.env.test.local integration/",
    "check": "deno check index.ts",
    "lint": "deno lint . ../_shared"
  }
}
```

(supabase-js stays at exactly the version the app resolved: check `pnpm why @supabase/supabase-js` first.) Run `cd supabase/functions/api && deno task test`. Expected: FAIL (`createApp` not exported, modules missing).

- [ ] **Step 3: Implement the foundation**

`supabase/functions/_shared/env.ts`:

```ts
export type ServerEnv = {
  supabaseUrl: string;
  publishableKey: string;
  secretKey: string;
  inviteBaseUrl: string | null;
  expoAccessToken: string | null;
};

type Get = (name: string) => string | undefined;

function fromDictionary(get: Get, name: string): string | undefined {
  const raw = get(name);
  if (!raw) return undefined;
  try {
    const value = (JSON.parse(raw) as Record<string, unknown>).default;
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
    // New API keys first (legacy anon/service_role keys are deprecated by the end of 2026).
    publishableKey: required(get, 'SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY'),
    secretKey: required(get, 'SUPABASE_SECRET_KEYS', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'),
    inviteBaseUrl: get('INVITE_BASE_URL')?.replace(/\/+$/, '') || null,
    expoAccessToken: get('EXPO_ACCESS_TOKEN') || null,
  };
}
```

`supabase/functions/_shared/supabase.ts`:

```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ServerEnv } from './env.ts';

const SERVER_AUTH = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Service-role client: bypasses RLS. Callers must scope every query to the verified user. */
export function createAdminClient(env: Pick<ServerEnv, 'supabaseUrl' | 'secretKey'>): SupabaseClient {
  return createClient(env.supabaseUrl, env.secretKey, { auth: SERVER_AUTH });
}

/**
 * Verifies a user access token with auth.getClaims(): locally via the cached JWKS for asymmetric
 * signing keys, or by asking the Auth server for symmetric (HS256) keys. Returns the user id.
 */
export function createAccessTokenVerifier(
  env: Pick<ServerEnv, 'supabaseUrl' | 'publishableKey'>,
): (token: string) => Promise<string | null> {
  const client = createClient(env.supabaseUrl, env.publishableKey, { auth: SERVER_AUTH });
  return async (token) => {
    const { data, error } = await client.auth.getClaims(token);
    if (error || !data) return null;
    const { sub, role, is_anonymous: isAnonymous } = data.claims;
    if (role !== 'authenticated' || isAnonymous === true || typeof sub !== 'string') return null;
    return sub;
  };
}
```

(`getClaims(jwt?, options?)` and its `{ data: { claims } }` shape are from `@supabase/auth-js` 2.118.0's `GoTrueClient.d.ts`.)

`supabase/functions/api/errors.ts`:

```ts
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiErrorBody, ApiErrorCode } from './contract.ts';

export const ERROR_STATUS = {
  bad_request: 400, unauthorized: 401, profile_required: 403, not_recipient: 403,
  not_found: 404, user_not_found: 404, request_not_found: 404, invite_not_found: 404,
  username_taken: 409, profile_exists: 409, already_friends: 409, invite_used: 409,
  invite_expired: 410, payload_too_large: 413,
  invalid_username: 422, invalid_display_name: 422, self_request: 422, own_invite: 422,
  internal: 500,
} as const satisfies Record<ApiErrorCode, ContentfulStatusCode>;

const KNOWN = new Set<string>(Object.keys(ERROR_STATUS));

export class ApiFailure extends Error {
  constructor(readonly code: ApiErrorCode, message: string = code.replaceAll('_', ' ')) {
    super(message);
  }
}

/** Maps a PostgREST/Postgres error from an rpc() call. Unknown errors never leak details. */
export function failureFromDb(error: { code?: string; message?: string }): ApiFailure {
  if (error.code === 'P0001' && error.message && KNOWN.has(error.message)) {
    return new ApiFailure(error.message as ApiErrorCode);
  }
  return new ApiFailure('internal', 'internal error');
}

export function errorResponse(c: Context, failure: ApiFailure): Response {
  const body: ApiErrorBody = { error: { code: failure.code, message: failure.message } };
  return c.json(body, ERROR_STATUS[failure.code]);
}
```

`supabase/functions/api/middleware.ts`: `requireUser(deps)` reads `Authorization: Bearer <token>`, calls `deps.verifyAccessToken`, throws `new ApiFailure('unauthorized')` on a missing or rejected token, and sets `c.set('userId', id)`. `readJsonObject(c)` parses the body and throws `ApiFailure('bad_request')` unless it's a plain object.

`supabase/functions/api/app.ts`:

```ts
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { ApiEnv, AppDeps } from './deps.ts';
import { ApiFailure, errorResponse } from './errors.ts';
import { health } from './routes/health.ts';
import { profileRoutes } from './routes/profile.ts';

export type ApiApp = ReturnType<typeof createApp>;

// No return annotation: basePath('/api') changes Hono's type parameters, so let TS infer them.
export function createApp(deps: AppDeps) {
  // Supabase passes requests on as /api/... (supabase.com/docs/guides/functions/routing).
  const app = new Hono<ApiEnv>().basePath('/api');

  app.use('*', bodyLimit({
    maxSize: 4_096, // LIMITS.MAX_ACTION_BYTES (§9.6)
    onError: (c) => errorResponse(c, new ApiFailure('payload_too_large')),
  }));
  app.route('/health', health);
  app.route('/profile', profileRoutes(deps));

  app.notFound((c) => errorResponse(c, new ApiFailure('not_found')));
  app.onError((err, c) => {
    if (err instanceof ApiFailure) return errorResponse(c, err);
    console.error('unhandled', err instanceof Error ? err.name : typeof err);
    return errorResponse(c, new ApiFailure('internal', 'internal error'));
  });
  return app;
}
```

`routes/profile.ts` (skeleton in this step): `profileRoutes(deps)` returns `new Hono<ApiEnv>().post('/claim', requireUser(deps), handler)`. The handler calls `readJsonObject(c)` and validates `username` (string, ≤ 64 chars) and optional `displayName` (string, ≤ 100 chars); anything else is `bad_request`. Full validation is the SQL function's job. For now it then throws `new ApiFailure('internal', 'not implemented')` where the RPC call will go (Step 5). **Every route attaches `requireUser(deps)` on the route itself**, and the route-table test above catches one that forgets.

`index.ts` becomes `const app = createApp(createDepsFromEnv());` followed by the existing default export. `testing/fakes.ts` exports `fakeDeps(overrides?: Partial<AppDeps>): AppDeps`: `admin` is a stub whose `rpc` throws "no database in unit tests", and `verifyAccessToken` returns null.

Run `deno task lint && deno task check && deno task test`. Expected: PASS (health, 404, route-table, 400, 413, errors, env).

- [ ] **Step 4: Integration harness + failing profile tests (api-test stack).**

`integration/stack.ts` (key parts):

```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ApiApp } from '../app.ts';
import type { AppDeps } from '../deps.ts';
import { fakeDeps } from '../testing/fakes.ts';
import { createAccessTokenVerifier } from '../../_shared/supabase.ts';

export type Stack = { url: string; publishableKey: string; secretKey: string; mailpitUrl: string };
export type TestUser = { id: string; email: string; token: string; username: string };

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** Reads `supabase status -o env` output loaded via --env-file (names checked at CLI 3.0.0). */
export function readStack(): Stack {
  const pick = (...names: string[]) => {
    for (const n of names) { const v = Deno.env.get(n); if (v) return v; }
    throw new Error(`missing ${names.join('|')}: run pnpm exec supabase status -o env > supabase/functions/api/.env.test.local`);
  };
  return {
    url: pick('API_URL'),
    publishableKey: pick('PUBLISHABLE_KEY', 'ANON_KEY'),
    secretKey: pick('SECRET_KEY', 'SERVICE_ROLE_KEY'),
    mailpitUrl: Deno.env.get('MAILPIT_URL') ?? 'http://127.0.0.1:54324',
  };
}

export const adminClient = (s: Stack) => createClient(s.url, s.secretKey, NO_SESSION);
export const anonClient = (s: Stack) => createClient(s.url, s.publishableKey, NO_SESSION);
export const userClient = (s: Stack, token: string): SupabaseClient =>
  createClient(s.url, s.publishableKey, { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${token}` } } });

export function depsFor(s: Stack, overrides: Partial<AppDeps> = {}): AppDeps {
  return fakeDeps({
    admin: adminClient(s),
    verifyAccessToken: createAccessTokenVerifier({ supabaseUrl: s.url, publishableKey: s.publishableKey }),
    ...overrides,
  });
}

/** A confirmed user with a real access token, made through the OTP path without email. */
export async function createTestUser(s: Stack): Promise<TestUser> {
  const email = `t-${crypto.randomUUID()}@example.com`;
  const admin = adminClient(s);
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error) throw created.error;
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error) throw link.error;
  const verified = await anonClient(s).auth.verifyOtp({ email, token: link.data.properties.email_otp, type: 'email' });
  if (verified.error || !verified.data.session) throw verified.error ?? new Error('no session');
  const id = created.data.user.id;
  return { id, email, token: verified.data.session.access_token, username: `t_${id.slice(0, 8)}` };
}

export function call(app: ApiApp, path: string, token: string | null, body: unknown): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return Promise.resolve(app.request(path, { method: 'POST', headers, body: JSON.stringify(body) }));
}

export async function claimProfile(app: ApiApp, u: TestUser): Promise<TestUser> {
  const res = await call(app, '/api/profile/claim', u.token, { username: u.username });
  if (res.status !== 200) throw new Error(`claim failed: ${res.status} ${await res.text()}`);
  await res.body?.cancel();
  return u;
}
```

(`generateLink` returns `properties.email_otp`, per auth-js 2.118.0's `GenerateLinkProperties`. If `verifyOtp` rejects `type: 'email'` for a magiclink OTP, use `link.data.properties.verification_type`.)

`integration/profile.test.ts`. Each test makes its own users, so tests are independent:

| Test | Expect |
|---|---|
| claim creates the profile | 200 `{ profile: { id: user.id, username: 't_…', displayName: 't_…', avatarUrl: null } }` |
| `'  T_ABC1234 '` is normalized | `profile.username === 't_abc1234'` |
| the same claim twice | both 200, same body |
| someone else's username | 409 `username_taken` |
| `'ab'` | 422 `invalid_username` |
| claim a different name after claiming | 409 `profile_exists` |
| no token | 401 `unauthorized` |
| client can't change its username through PostgREST | `userClient(...).from('profiles').update({ username: 'x' }).eq('id', id)` → `error.code === '42501'` |
| client can change its display name through PostgREST | `update({ display_name: 'New' })` → no error; re-read shows `New` |

`integration/auth-otp.test.ts` (needs Mailpit):

```ts
Deno.test('email OTP: the email shows a 6-digit code that signs the user in', async () => {
  const email = `otp-${crypto.randomUUID()}@example.com`;
  const anon = anonClient(stack);
  assertEquals((await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })).error, null);
  const message = await waitForMail(stack.mailpitUrl, email); // polls GET /api/v1/messages for ≤ 5 s
  const code = message.text.match(/\b(\d{6})\b/)?.[1];
  assert(code, 'a 6-digit code is in the email');
  assert(!message.text.includes('/auth/v1/verify'), 'no sign-in link in the email');
  const { data, error } = await anon.auth.verifyOtp({ email, token: code, type: 'email' });
  assertEquals(error, null);
  assert(data.session?.access_token);
});
```

Add a second case: the returning user (second `signInWithOtp` after `max_frequency`, ≥ 1.1 s later) also gets a code. That covers the Magic Link template as well as the Confirm signup one.

Add the two root scripts from "Local services" to `package.json`, then run:

```bash
pnpm dev:api:stop                                       # if the lean dev:api stack is up
pnpm test:api:up                                        # db, kong, gotrue, postgrest, mailpit; writes .env.test.local (git-ignored by .env.*)
cut -d= -f1 supabase/functions/api/.env.test.local      # confirm API_URL / PUBLISHABLE_KEY / SECRET_KEY names
cd supabase/functions/api && deno task test:integration
```

Expected before Step 5: the profile tests FAIL with 500 `internal` (the handler is still a skeleton); the "no token → 401" row and the two PostgREST rows already pass. The OTP test should PASS once Step 1's config is loaded (`pnpm dev:api:stop && pnpm test:api:up` reloads `config.toml`).

- [ ] **Step 5: Make it pass.** Replace the skeleton's `throw` with `deps.admin.rpc('claim_profile', { p_user_id: userId, p_username, p_display_name })`, map errors with `failureFromDb`, and return `ClaimProfileResponse`, mapping `{ id, username, display_name, avatar_url }` to `{ id, username, displayName, avatarUrl }`. Re-run `deno task test` and `deno task test:integration`. Expected: all green.

- [ ] **Step 6: Live smoke through the Edge Runtime** (app-dev stack):

```bash
pnpm dev:api:stop && pnpm dev:api:auth            # terminal 1; serves api with config.toml's verify_jwt = false
curl -s http://127.0.0.1:54321/functions/v1/api/health
curl -s -X POST http://127.0.0.1:54321/functions/v1/api/profile/claim -d '{}' -H 'Content-Type: application/json'
```

Expected: `{"status":"ok",…}`, then `{"error":{"code":"unauthorized","message":"unauthorized"}}` (401). Check the serve log for the env variable *names* the runtime provides (log names only, temporarily, never values) and record them in ADR 0003.

- [ ] **Step 7: CI.** Replace the `functions` job's steps (job name unchanged):

```yaml
  functions:
    name: functions
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile          # pinned Supabase CLI
      - uses: denoland/setup-deno@v2
        with: { deno-version: 2.9.8 }
      - name: deno lint / check / unit tests
        working-directory: supabase/functions/api
        run: deno task lint && deno task check && deno task test
      # Same script developers run, so the service list lives in one place (package.json).
      - name: Start Supabase (db, kong, gotrue, postgrest, mailpit) and export its env
        run: pnpm test:api:up
      - name: deno integration tests
        working-directory: supabase/functions/api
        run: deno task test:integration
```

Push. Expected: `js`, `functions`, `db` all green.

- [ ] **Step 8: ADR 0003** `docs/decisions/0003-api-auth-and-keys.md` from `docs/decisions/0000-template.md`. Context: ADR 0001 left `verify_jwt = false` for Phase 0; one function holds a public route, user routes and (Phase 3) a secret-key route; legacy keys are deprecated by the end of 2026; Supabase's API-keys guide says functions must authorize API keys in code. Options: (1) `verify_jwt = true` plus a second function for `/health`: breaks §5's single `api` function and doesn't cover `/internal/sweep`; (2) `@supabase/server` `withSupabase`: Supabase's recommendation, but brand new, with an unsettled Hono bridge, JWKS-only; (3) `getClaims` middleware (chosen). Decision: D1 + D2. Consequences: every new route attaches `requireUser` (enforced by the route-table test); `/internal/sweep` (3.6) checks the secret key in code; the app sends the user access token as `Bearer`; the env-name fallbacks and the names observed in Step 6. Status: Proposed → Accepted on merge.

- [ ] **Step 9: Closing routine.** Commits: `test: add api unit and integration tests for auth and profile claim`, `feat: add api auth middleware, error contract and POST /profile/claim`, `chore: send 6-digit codes in local auth emails`, `ci: run api integration tests against a lean supabase stack`, `docs: add ADR 0003 api auth and keys`. Tick nothing yet (1.2 also needs the onboarding UI).

---

## PR 3 · App auth: secure session, email-code sign-in, gating, sign-out (task 1.1)

**Branch:** `feat/app-auth` · **Workstream B** · depends on PR 0 only. Local testing needs GoTrue and Mailpit, so it uses `pnpm dev:api:auth` (from PR 2). If PR 2 hasn't merged yet, run its command by hand: `pnpm exec supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,logflare,vector,supavisor`.

**Files:**
- Create: `apps/mobile/src/lib/env.ts`, `src/lib/chunked-storage.ts`, `src/lib/chunked-storage.test.ts`, `src/lib/secure-store-kv.ts`, `src/lib/supabase.ts`, `src/lib/query-client.ts`
- Create: `apps/mobile/src/auth/session-provider.tsx`, `src/auth/email-otp.ts`, `src/auth/email-otp.test.ts`, `src/lib/sign-out.ts`
- Create: `apps/mobile/src/app/(auth)/_layout.tsx`, `(auth)/sign-in.tsx`, `(auth)/verify.tsx`
- Modify: `apps/mobile/src/app/_layout.tsx` (providers, splash, guards), `src/app/index.tsx` (signed-in placeholder + Sign out)
- Create: `apps/mobile/vitest.config.ts`; modify `apps/mobile/package.json` (`"test": "vitest run"`)
- Modify: `apps/mobile/.env.example` and root `.env.example`: rename `EXPO_PUBLIC_SUPABASE_ANON_KEY` → `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (D2). `grep -rn SUPABASE_ANON_KEY` across the repo and every open branch's docs (e.g. `docs/dev-environments.md` on PR #7), and tell that PR's author.

**No new dependencies.** `@supabase/supabase-js` and `expo-secure-store` (with its config plugin) are already installed. No URL polyfill: Expo SDK 58 ships built-in `URL` / `URLSearchParams` on native. Add `react-native-url-polyfill` only if the boot test shows a URL error, and note it in ADR 0002.

**Interfaces:**
- Produces: `supabase` (the app's client); `useSession(): AuthState` where `AuthState = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; session: Session }`; `signOut(): Promise<void>`; `queryClient`; `createChunkedStorage(kv: KeyValueStore, chunkBytes?: number): KeyValueStore`; `normalizeEmail`, `isEmail`, `isOtpCode`.

### Steps

- [ ] **Step 1: Vitest for pure app modules.** `apps/mobile/vitest.config.ts`: `defineConfig({ test: { include: ['src/**/*.test.ts'], environment: 'node' } })`. Tests import only modules with no React Native imports.

- [ ] **Step 2: Failing tests for the storage adapter** (`src/lib/chunked-storage.test.ts`), using an in-memory `KeyValueStore` that counts writes and can be told to throw after N writes:

| Test | Expect |
|---|---|
| round-trips a 5 KB ASCII value | `getItem` returns it; every stored chunk ≤ 1,800 UTF-8 bytes |
| round-trips multi-byte text (emoji, accents) | identical string; chunks split on code-point boundaries |
| shrinking a value removes the old slot's chunks | no keys left beyond the pointer + new chunks |
| `removeItem` | every key for that item is gone; `getItem` → null |
| missing item | `getItem` → null |
| crash mid-write (kv throws after 2 writes) | `getItem` still returns the **previous** value |
| a missing chunk under the current pointer | `getItem` → null and the item is cleared (forces a fresh sign-in, never a half session) |
| keys with characters SecureStore forbids | sanitized to `[A-Za-z0-9._-]` |

`src/auth/email-otp.test.ts`: `normalizeEmail(' A@B.co ')` → `'a@b.co'`; `isEmail` accepts `a@b.co`, rejects `a@b`; `isOtpCode('123456')` true, `'12345'` / `'12a456'` false.

Run `pnpm --filter @versus/mobile test`. Expected: FAIL (modules missing).

- [ ] **Step 3: Implement the adapter.**

```ts
// src/lib/chunked-storage.ts: pure, no React Native imports.
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * Stores large values (the Supabase session) across several SecureStore entries.
 * Layout: `<key>` holds a pointer {"slot":"a"|"b","n":<chunks>}; chunks live at `<key>.<slot>.<i>`.
 * Writes go to the inactive slot, then the pointer flips, so a crash mid-write leaves the old
 * value readable.
 */
export function createChunkedStorage(kv: KeyValueStore, chunkBytes = 1_800): KeyValueStore;
```

`setItem`: read the pointer; target the other slot; delete any leftover chunks in the target slot (index upward until one is missing); write the chunks; write the pointer; delete the old slot's `n` chunks. `getItem`: read the pointer; read `n` chunks; if any is missing, `removeItem` and return null. `removeItem`: delete both slots' chunks and the pointer. Split by UTF-8 byte length using `TextEncoder`, never mid code point.

`src/lib/secure-store-kv.ts` wraps `expo-secure-store` (`getItemAsync` / `setItemAsync` / `deleteItemAsync`, default `keychainAccessible` `WHEN_UNLOCKED`) as a `KeyValueStore`.

Run the tests. Expected: PASS.

- [ ] **Step 4: Supabase client** (`src/lib/supabase.ts`), following Supabase's Expo guide and the `startAutoRefresh` reference:

```ts
import { createClient, processLock } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { clientEnv } from './env';
import { createChunkedStorage } from './chunked-storage';
import { secureStoreKv } from './secure-store-kv';

export const supabase = createClient(clientEnv.supabaseUrl, clientEnv.supabasePublishableKey, {
  auth: {
    storage: createChunkedStorage(secureStoreKv),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    lock: processLock, // re-exported from @supabase/auth-js 2.118.0
  },
});

// Refresh tokens only while the app is in the foreground. Register once, at module load.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
```

`src/lib/env.ts` reads `process.env.EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_API_URL` with direct property access (so Expo inlines them), and throws a clear error naming any missing variable.

- [ ] **Step 5: Session provider and guards** (Expo Router authentication guide, protected routes, SDK 58).

`src/auth/session-provider.tsx` subscribes once with `supabase.auth.onAuthStateChange((event, session) => …)`, which fires `INITIAL_SESSION` first. It only sets React state inside the callback; calling `supabase.auth` inside the callback can deadlock on the auth lock.

`src/app/_layout.tsx`:

```tsx
import * as Sentry from '@sentry/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SessionProvider, useSession } from '@/auth/session-provider';
import { queryClient } from '@/lib/query-client';
import { initSentry, isSentryEnabled } from '@/lib/sentry';

// Unchanged from task 0.7: before the first render, so startup errors are captured too.
initSentry();
void SplashScreen.preventAutoHideAsync();

// Unchanged from task 0.7: wrap only when Sentry was initialised.
export default isSentryEnabled() ? Sentry.wrap(RootLayout) : RootLayout;

function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RootNavigator />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const auth = useSession();
  const signedIn = auth.status === 'signedIn';
  useEffect(() => {
    if (auth.status !== 'loading') void SplashScreen.hideAsync();
  }, [auth.status]);

  return (
    <Stack screenOptions={{ headerTitle: 'Versus' }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Screen name="debug" />
    </Stack>
  );
}
```

PR 4 replaces `index` with the onboarding and `(tabs)` guards.

- [ ] **Step 6: Screens.**
  - `(auth)/sign-in.tsx`: email field (`keyboardType="email-address"`, `autoCapitalize="none"`, `autoComplete="email"`), a "Send code" button disabled until `isEmail`. It calls `supabase.auth.signInWithOtp({ email: normalizeEmail(input), options: { shouldCreateUser: true } })`, then `router.push({ pathname: '/verify', params: { email } })`. Errors show inline (including the rate-limit message).
  - `(auth)/verify.tsx`: a 6-digit field (`keyboardType="number-pad"`, `textContentType="oneTimeCode"`, `autoComplete="one-time-code"`, `maxLength={6}`). It auto-submits on 6 digits with `supabase.auth.verifyOtp({ email, token, type: 'email' })`. On success, the guard flips (no manual navigation). "Resend code" is enabled after 60 s, matching the hosted per-user limit. Wrong or expired code: "That code didn't work. Check the latest email or resend."
  - `index.tsx` (temporary): "Signed in as {email}" and a Sign out button.
  - `src/lib/sign-out.ts`: `signOut()` = `supabase.auth.signOut()` then `queryClient.clear()`. PR 8 adds push-token cleanup before it.

- [ ] **Step 7: Verify on devices** (app-dev stack: `pnpm dev:api:auth`; `apps/mobile/.env.local` from `pnpm exec supabase status`; Android uses `10.0.2.2` instead of `127.0.0.1`):
  1. `pnpm --filter @versus/mobile ios`: sign in with a new email, read the code at `http://127.0.0.1:54324`, enter it → signed-in screen.
  2. Kill and relaunch the app → still signed in, with no sign-in flash after the splash.
  3. Sign out → sign-in screen; relaunch → still signed out.
  4. Same on the Android emulator (blocked on 0.1; add the evidence before ticking 1.1).
  5. Screenshots → `docs/evidence/phase-1/1.1-*.png`.

- [ ] **Step 8: Closing routine.** `pnpm lint && pnpm typecheck && pnpm test` (Vitest now runs in `apps/mobile` too). Commits: `test: add chunked secure storage and email otp helper tests`, `feat: add supabase client with chunked secure-store session`, `feat: add email code sign-in, auth gating and sign-out`. Tick **1.1** once the iOS and Android evidence exists.

---

## PR 4 · Onboarding, tabs shell, profile screen (task 1.2 app)

**Branch:** `feat/app-onboarding` · **Workstream B** · depends on PR 2 and PR 3

**Files:**
- Create: `apps/mobile/src/api/types.ts`, `src/api/client.ts`, `src/api/profile.ts`
- Create: `apps/mobile/src/lib/username.ts`, `src/lib/username.test.ts`, `src/hooks/use-my-profile.ts`
- Create: `apps/mobile/src/app/onboarding.tsx`, `src/app/rules.tsx` (stub until 2.6)
- Create: `apps/mobile/src/app/(tabs)/_layout.tsx`, `(tabs)/index.tsx` (Home, moved from `src/app/index.tsx`), `(tabs)/profile.tsx`
- Delete: `apps/mobile/src/app/index.tsx`
- Modify: `apps/mobile/src/app/_layout.tsx` (three guards)

**Interfaces:**
- Consumes: `POST /api/profile/claim`, the `contract.ts` types (PR 2), `supabase` / `useSession` (PR 3).
- Produces: `type ApiPath = '/profile/claim' | '/friends/request' | '/friends/respond' | '/friends/remove' | '/invites' | '/invites/accept'` (relative to `EXPO_PUBLIC_API_URL`, which already ends in `/functions/v1/api`; PRs 5 and 7 add their paths); `apiPost<TRes>(path: ApiPath, body: unknown): Promise<TRes>` and `class ApiError extends Error { status: number; code: ApiErrorCode | 'network' }`; `claimProfile(req: ClaimProfileRequest): Promise<PublicProfile>`; `useMyProfile(): UseQueryResult<PublicProfile | null>` with key `MY_PROFILE_KEY = ['profile', 'me']`; `USERNAME_PATTERN`, `normalizeUsername`, `isValidUsername`.

### Steps

- [ ] **Step 1: Failing tests** (`src/lib/username.test.ts`): `normalizeUsername('  Al_ICE ')` → `'al_ice'`; `isValidUsername` true for `abc`, `a_1`, 20 chars; false for `ab`, 21 chars, `a-b`, `ALICE` (before normalizing), `''`. The pattern mirrors the SQL check (the SQL check stays the authority).

- [ ] **Step 2: Typed API client.** `src/api/types.ts`:

```ts
// Single source of truth: the server's HTTP contract (types only, erased at build time).
export type * from '../../../../supabase/functions/api/contract.ts';
```

`src/api/client.ts`: `apiPost` reads the current access token with `supabase.auth.getSession()` (refreshed by auto-refresh), POSTs JSON to `${clientEnv.apiUrl}${path}` with `Authorization: Bearer <token>` and a 10 s timeout (same `AbortController` pattern as `src/api/health.ts`), and turns non-2xx `ApiErrorBody` responses into `ApiError`. Network failures become `ApiError(0, 'network')`. If `tsc` or Metro objects to the cross-root type re-export, fall back to a hand-kept copy of the types (D8) and note it in the PR.

- [ ] **Step 3: Profile query + three guards.** `useMyProfile()` is enabled only when signed in. It selects `id, username, display_name, avatar_url` from `profiles` with `.eq('id', session.user.id).maybeSingle()` and maps the row to `PublicProfile`. The root layout becomes:

```tsx
const auth = useSession();
const profile = useMyProfile();
const signedIn = auth.status === 'signedIn';
const profileKnown = signedIn && profile.isSuccess;
const hasProfile = profileKnown && profile.data !== null;
// Keep the splash up until auth is known and, when signed in, the profile query has settled.
const ready = auth.status === 'signedOut' || (signedIn && !profile.isPending);

<Stack.Protected guard={!signedIn}>
  <Stack.Screen name="(auth)" options={{ headerShown: false }} />
</Stack.Protected>
<Stack.Protected guard={profileKnown && !hasProfile}>
  <Stack.Screen name="onboarding" options={{ headerTitle: 'Welcome' }} />
</Stack.Protected>
<Stack.Protected guard={hasProfile}>
  <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
</Stack.Protected>
<Stack.Screen name="rules" options={{ headerTitle: 'Rules' }} />
<Stack.Screen name="debug" />
```

If the profile query errors (offline), render a full-screen "Can't reach Versus" view with Retry instead of the stack.

- [ ] **Step 4: Onboarding** (`src/app/onboarding.tsx`, one screen with three steps, matching ROADMAP "username → display name → rules → home"):
  1. **Username:** lowercases as the user types; inline rule hint; a debounced (400 ms) availability check via `supabase.from('profiles').select('id').eq('username', u).maybeSingle()`, for UX only.
  2. **Display name:** pre-filled with the username, 1–40 characters, trimmed.
  3. **Rules (stub):** three plain bullets: coins have no cash value and can't be bought or cashed out; both players stake the same amount; the winner gets the pot minus a 10% fee. A link opens `/rules`, then "I agree, create my profile" calls `claimProfile({ username, displayName })`. On success, `queryClient.setQueryData(MY_PROFILE_KEY, profile)`, and the guard flips to `(tabs)`. `username_taken` → back to step 1 with "That username is taken."
  - Recording `rules_accepted_version` is task 2.6, not Phase 1.

- [ ] **Step 5: Tabs.** `(tabs)/_layout.tsx` uses `Tabs` with Home (`index`) and Profile now; Friends is added in PR 6, and Wallet in Phase 2. `(tabs)/profile.tsx` shows `@username`, an editable display name saved straight to `profiles` under RLS (`update({ display_name }).eq('id', me.id).select('id, username, display_name, avatar_url').single()`), and Sign out. `rules.tsx` is a stub screen: "Full rules arrive with task 2.6" plus the three bullets.

- [ ] **Step 6: Verify** (app-dev stack: `pnpm dev:api:auth`): new user → code → username (try a taken one) → display name → rules → Home. Relaunch → Home directly. Edit the display name → it persists. Sign out → sign in → Home (the profile already exists). Screenshots → `docs/evidence/phase-1/1.2-*.png`.

- [ ] **Step 7: Closing routine.** Commits: `test: add username helper tests`, `feat: add typed api client and onboarding with profile claim`, `feat: add tabs shell and profile screen`. Tick **1.2** (PR 1 pgTAP + PR 2 route + this UI).

---

## PR 5 · Friends API (task 1.3 API)

**Branch:** `feat/api-friends` · **Workstream A** · depends on PR 2

**Files:**
- Create: `supabase/functions/api/routes/friends.ts`, `integration/friends.test.ts`
- Modify: `supabase/functions/api/contract.ts` (friend types), `app.ts` (mount `/friends`)

**Interfaces:**
- Consumes: `request_friend`, `respond_friend`, `remove_friend` (PR 1); `requireUser`, `readJsonObject`, `failureFromDb` (PR 2).
- Produces: `POST /api/friends/request` (`{ username }` → `{ friendId, status }`), `/respond` (`{ userId, accept }` → `{ friendId, status }`), `/remove` (`{ userId }` → `{ removed }`). `userId` must be a UUID string (else `bad_request`), and `accept` a boolean.

### Steps

- [ ] **Step 1: Failing integration tests** (`integration/friends.test.ts`). The headline test:

```ts
import { assertEquals } from '@std/assert';
import { createApp } from '../app.ts';
import { call, claimProfile, createTestUser, depsFor, readStack, userClient } from './stack.ts';

const stack = readStack();

Deno.test('friends: request → accept → remove', async () => {
  const app = createApp(depsFor(stack));
  const alice = await claimProfile(app, await createTestUser(stack));
  const bob = await claimProfile(app, await createTestUser(stack));

  const req = await call(app, '/api/friends/request', alice.token, { username: bob.username });
  assertEquals(req.status, 200);
  assertEquals(await req.json(), { friendId: bob.id, status: 'pending' });

  const acc = await call(app, '/api/friends/respond', bob.token, { userId: alice.id, accept: true });
  assertEquals(acc.status, 200);
  assertEquals(await acc.json(), { friendId: alice.id, status: 'accepted' });

  const seen = await userClient(stack, bob.token).from('friendships').select('status');
  assertEquals(seen.data, [{ status: 'accepted' }]); // Bob's own RLS view

  const rem = await call(app, '/api/friends/remove', alice.token, { userId: bob.id });
  assertEquals(await rem.json(), { removed: true });
  const after = await userClient(stack, bob.token).from('friendships').select('status');
  assertEquals(after.data, []);
});
```

The other tests, each with fresh users:

| Test (ROADMAP 1.3 accept rows in bold) | Expect |
|---|---|
| **self-request** | 422 `self_request` (also with the username in capitals) |
| **duplicate request is idempotent** | second call 200 `{ status: 'pending' }`; Alice's RLS view shows exactly one row |
| mutual requests | Bob requesting Alice back → 200 `{ status: 'accepted' }` |
| unknown username | 404 `user_not_found` |
| requester tries to accept own request | 403 `not_recipient` |
| decline | 200 `{ status: 'declined' }`; neither side sees a row |
| caller without a profile | 403 `profile_required` |
| remove twice | second → 200 `{ removed: false }` |
| bad body (`userId: 'x'`, `accept: 'yes'`) | 400 `bad_request` |
| a third user can't see Alice–Bob | Carol's RLS view is empty |

Run `deno task test:integration`. Expected: FAIL (404 `not_found` on the routes).

- [ ] **Step 2: Implement** `routes/friends.ts` (each route with `requireUser(deps)`; one `admin.rpc(...)` per route; map snake_case jsonb to the camelCase contract). Mount at `/friends`. Re-run: PASS. The unit route-table test now covers three more routes automatically.

- [ ] **Step 3: Closing routine.** Commits: `test: add friends api integration tests`, `feat: add friends request, respond and remove routes`. Tick nothing yet (1.3 also needs the Friends tab).

---

## PR 6 · Friends tab (task 1.3 app)

**Branch:** `feat/app-friends` · **Workstream B** · depends on PR 4 and PR 5

**Files:**
- Create: `apps/mobile/src/api/friends.ts`, `src/lib/friendships.ts`, `src/lib/friendships.test.ts`
- Create: `apps/mobile/src/hooks/use-friends.ts`, `src/hooks/use-username-search.ts`
- Create: `apps/mobile/src/components/friend-row.tsx`, `src/app/(tabs)/friends.tsx`
- Modify: `apps/mobile/src/app/(tabs)/_layout.tsx` (add the Friends tab)

**Interfaces:**
- Produces: `requestFriend(username)`, `respondFriend(userId, accept)`, `removeFriend(userId)`; `type FriendshipRow = { user_a: string; user_b: string; requested_by: string; status: 'pending' | 'accepted'; created_at: string; accepted_at: string | null }`; `classifyFriendships(rows: FriendshipRow[], myId: string): { incoming: string[]; outgoing: string[]; friends: string[] }` (other users' ids, newest first); `escapeLikePrefix(q: string): string`; `FRIENDS_KEY = ['friends']`.

### Steps

- [ ] **Step 1: Failing tests** (`src/lib/friendships.test.ts`): classification of pending-from-me (outgoing), pending-to-me (incoming), accepted (friends) with me as `user_a` and as `user_b`; newest first; `escapeLikePrefix('a_b%')` → `'a\\_b\\%'` (the `_` in usernames is a LIKE wildcard).

- [ ] **Step 2: Implement.** `useFriends()` reads `friendships` (RLS returns only mine), then the other users' `profiles` (`.in('id', ids)`), and returns `{ incoming, outgoing, friends }` as `PublicProfile[]`. `useUsernameSearch(q)` lowercases the query; when it has ≥ 2 characters, it runs `profiles.select('id, username, display_name, avatar_url').like('username', escapeLikePrefix(q) + '%').neq('id', me).limit(20)`.

- [ ] **Step 3: Friends tab UI.** A search box with results and an "Add" button (→ `requestFriend`, then the row shows "Requested"). Sections: **Requests** (Accept / Decline), **Sent** (Cancel → `removeFriend`), **Friends** (Remove with a confirm dialog). Every mutation invalidates `FRIENDS_KEY`. Pull-to-refresh and refetch on tab focus (no Realtime in Phase 1). Empty state: "No friends yet. Search by username or send an invite link" (the invite button lands in PR 7). Error codes map to friendly text (`user_not_found` → "No one has that username").

- [ ] **Step 4: Verify** with two simulator/emulator sessions (or one device + a second user driven by the API test helpers): search → add → the other side sees the request → accept → both lists show the friend → remove. Screenshots → `docs/evidence/phase-1/1.3-*.png`.

- [ ] **Step 5: Closing routine.** Commits: `test: add friendship classification tests`, `feat: add friends tab with search, requests and removal`. Tick **1.3** (PR 5 tests + this UI).

---

## PR 7 · Invite links (task 1.4)

**Branch:** `feat/invites` · **Workstreams A + B** · depends on PR 5 and PR 6. The phone test needs 🧑 H7–H10.

**Files:**
- Create: `supabase/functions/api/lib/invite-code.ts`, `invite-code.test.ts`, `routes/invites.ts`, `integration/invites.test.ts`
- Modify: `supabase/functions/api/contract.ts`, `app.ts`, `deps.ts` (`inviteBaseUrl`, `randomBytes`, `now`), `testing/fakes.ts`, `integration/stack.ts`
- Create: `apps/mobile/src/api/invites.ts`, `src/stores/pending-invite.ts`, `src/hooks/use-pending-invite-resume.ts`, `src/components/invite-button.tsx`, `src/app/i/[code].tsx`
- Modify: `apps/mobile/src/app/(tabs)/friends.tsx` (Invite button), `src/app/_layout.tsx` (unguarded `i/[code]` screen + resume hook), `apps/mobile/app.config.ts` (`INVITE_HOST` → `ios.associatedDomains`, `android.intentFilters`), `apps/mobile/eas.json` (`INVITE_HOST` in the `development` / `preview` `env`, once H7 is done), both `.env.example` files (`INVITE_HOST=`)
- Create: `web/index.html`, `web/i/index.html`, `web/.well-known/apple-app-site-association`, `web/.well-known/assetlinks.json`, `web/_headers`, `web/_redirects`, `web/README.md` (hosting steps for the human)

**Interfaces:**
- Produces: `INVITE_CODE_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'` (Crockford base32, lowercase: no i, l, o, u), `INVITE_CODE_LENGTH = 10` (50 bits), `INVITE_TTL_DAYS = 7`; `generateInviteCode(randomBytes: (n: number) => Uint8Array): string` (each byte & 31, unbiased because 256 is a multiple of 32); `isInviteCode(s: string): boolean` (`/^[0-9a-hjkmnp-tv-z]{10}$/`).
- `POST /api/invites` (`{}` → `{ code, url, expiresAt }`): `url` is `${inviteBaseUrl}/i/${code}`, or `versus://i/${code}` when `inviteBaseUrl` is null. On a `23505` collision, retry once with a new code.
- `POST /api/invites/accept` (`{ code }` → `{ inviter, status: 'accepted' }`). Input is trimmed and lowercased; a malformed code is `invite_not_found` (no format oracle). Invites carry no game/stake in Phase 1 (task 3.5 adds them).
- App: `setPendingInvite(code)`, `getPendingInvite()`, `clearPendingInvite()` (in memory + SecureStore key `versus.pending-invite`, so the code survives the app being killed while the user reads the sign-in email).

### Steps

- [ ] **Step 1: Failing tests.**
  - `invite-code.test.ts`: length 10; only alphabet characters; deterministic for a fixed `randomBytes`; `isInviteCode` rejects uppercase, `i/l/o/u`, and 9 or 11 characters.
  - `integration/invites.test.ts`, with `depsFor(stack, { inviteBaseUrl: 'https://invite.test', now: () => fixed })`:

| Test | Expect |
|---|---|
| create | 200; `url === 'https://invite.test/i/' + code`; `expiresAt` = now + 7 days |
| create without `inviteBaseUrl` | `url === 'versus://i/' + code` |
| accept → friendship | 200 `{ inviter: { id: alice.id, … }, status: 'accepted' }`; both RLS views show an accepted row |
| accept own invite | 422 `own_invite` |
| second user accepts a used invite | 409 `invite_used` |
| same user accepts again | 200 (idempotent) |
| expired (insert via the admin client with a past `expires_at`) | 410 `invite_expired` |
| unknown / malformed code | 404 `invite_not_found` |
| accept while a pending request exists | 200; the row becomes accepted |
| acceptor without a profile | 403 `profile_required` |

  Run `deno task test` and `deno task test:integration`. Expected: FAIL.

- [ ] **Step 2: Implement the routes**, mount `/invites`, and re-run both tasks: PASS.

- [ ] **Step 3: App flow.**
  - **Share:** `invite-button.tsx` calls `createInvite()`, then React Native's `Share.share({ message: \`Add me on Versus: ${url}\`, url })`. On Android only `message` is used, so the URL is in the message too. This reaches any contact through Messages, WhatsApp and so on.
  - **Open:** `src/app/i/[code].tsx` is **outside every guard**, so cold-start universal links open it in any auth state. It normalizes and validates the code ("This invite link looks broken" if invalid), then:
    - signed out → `setPendingInvite(code)`, "Sign in to accept your invite" → `router.replace('/sign-in')`;
    - signed in without a profile → `setPendingInvite(code)` → `router.replace('/onboarding')`;
    - has a profile → "You've been invited to be friends on Versus" with an **Accept invite** button (explicit consent; no auto-accept) → `acceptInvite(code)` → "You and @{inviter.username} are now friends" → `clearPendingInvite()`, invalidate `FRIENDS_KEY`, and "Go to Friends". Errors map to text (`invite_expired` → "This invite has expired. Ask for a new one.").
  - **Resume:** `usePendingInviteResume()` in the root navigator. Once the user has a profile and a pending code exists, `router.push({ pathname: '/i/[code]', params: { code } })`. That is the "new user who opens the link signs up and lands on the friendship confirmation" path.

- [ ] **Step 4: Native link config** (`app.config.ts`, following Expo's iOS Universal Links and Android App Links guides):

```ts
// Invite link host, e.g. "versus-minigames.me" (build time only, not secret). Set in eas.json's
// `development` and `preview` profile `env` once 🧑 H7 picks the domain; listed (empty) in both
// .env.example files next to EAS_PROJECT_ID. Unset (the default for local simulator builds) means
// invites use the versus:// scheme only, so local builds never need the Associated Domains
// entitlement or an Apple team.
const INVITE_HOST = readInviteHost(); // validates a bare hostname: no scheme, no path

ios: {
  …,
  ...(INVITE_HOST ? { associatedDomains: [`applinks:${INVITE_HOST}`] } : {}),
},
android: {
  …,
  ...(INVITE_HOST
    ? { intentFilters: [{ action: 'VIEW', autoVerify: true,
        data: [{ scheme: 'https', host: INVITE_HOST, pathPrefix: '/i/' }],
        category: ['BROWSABLE', 'DEFAULT'] }] }
    : {}),
},
```

  Expo Router maps both `https://<host>/i/<code>` and `versus://i/<code>` to `src/app/i/[code].tsx` with no extra linking config (the scheme `versus` is already set). Verify with `npx expo config --type introspect`: there is no `associatedDomains` without `INVITE_HOST`, and it is present with `INVITE_HOST=example.test`.

- [ ] **Step 5: `web/` site** (any static host that supports `_headers` / `_redirects`, e.g. Cloudflare Pages or Netlify; §14 #9):
  - `web/.well-known/apple-app-site-association` (no extension; HTTPS; no redirects; `Content-Type: application/json`):

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["APPLE_TEAM_ID.com.versusminigames.app"],
        "components": [{ "/": "/i/*", "comment": "Friend invites" }]
      }
    ]
  }
}
```

  - `web/.well-known/assetlinks.json`:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.versusminigames.app",
      "sha256_cert_fingerprints": ["ANDROID_SHA256_FINGERPRINT"]
    }
  }
]
```

    `APPLE_TEAM_ID` and `ANDROID_SHA256_FINGERPRINT` are public values a human supplies (🧑 H8, H9). The agent commits them once given; they are not secrets.
  - `web/_headers`: `Content-Type: application/json` for both `/.well-known/` files. `web/_redirects`: `/i/*  /i/index.html  200` (a rewrite, not a redirect; it must not match `/.well-known/*`).
  - `web/i/index.html`: a static page. Its inline script reads the code from `location.pathname`, validates it with the same pattern as `isInviteCode`, and shows an **Open in Versus** button (`versus://i/<code>`) plus "Versus is a private class beta. Ask the person who invited you for an install link, install it, then tap this link again." No auto-redirect and no tracking. `web/index.html` is a one-paragraph landing page.

- [ ] **Step 6: Local verification** (no domain needed):

```bash
xcrun simctl openurl booted "versus://i/<code from POST /invites>"
adb shell am start -a android.intent.action.VIEW -d "versus://i/<code>"
```

  Check each auth state (signed out, no profile, has profile) on the simulator. Screenshots → `docs/evidence/phase-1/1.4-*.png`.

- [ ] **Step 7: 🧑 HUMAN two-phone acceptance (1.4).** Needs H6–H10 done and dev builds installed with `INVITE_HOST` set. Phone A (signed in) taps Invite → shares over iMessage or WhatsApp → Phone B (Versus installed, never signed in) taps the link → the app opens on the invite screen → signs up → onboarding → lands back on the invite → Accept → both phones' Friends tabs show each other. Record a screen recording or screenshots. If iOS universal links are blocked on the Apple account, run it with two Android phones, or with iOS using the landing page's "Open in Versus" button, and note which path was used.

- [ ] **Step 8: Closing routine.** Commits: `test: add invite code and invites api tests`, `feat: add invite create and accept routes`, `feat: add invite sharing and deep-link acceptance in the app`, `feat: add invite landing page and app link association files`. Tick **1.4** only after Step 7.

---

## PR 8 · Push notifications (task 1.5)

**Branch:** `feat/push` · **Workstreams A + B** · depends on PR 5, PR 6 and Phase 0.7 (projectId). The phone test needs 🧑 H11–H13.

**Files:**
- Create: `supabase/functions/_shared/push.ts`, `supabase/functions/api/push.test.ts` (unit, no stack)
- Modify: `supabase/functions/api/deps.ts` (`push`), `index.ts` / `createDepsFromEnv` (Expo sender), `testing/fakes.ts` (`recordingPush()`), `routes/friends.ts` (notify on a new request), `integration/friends.test.ts` (assert the push)
- Install (app): `pnpm dlx expo install expo-notifications` in `apps/mobile`. It must resolve to the SDK 58 version; if pnpm's 24 h rule rejects it, use the previous patch. Then regenerate native folders (`CI=1 pnpm exec expo prebuild --clean --platform ios`).
- Modify: `apps/mobile/app.config.ts` (`'expo-notifications'` plugin; Android `defaultChannel: 'default'`)
- Create: `apps/mobile/src/lib/push.ts`, `src/hooks/use-push-registration.ts`
- Modify: `apps/mobile/src/app/(tabs)/_layout.tsx` (register after onboarding), `src/app/_layout.tsx` (notification handler, tap → navigate), `src/lib/sign-out.ts` (unregister first)

**Interfaces:**

```ts
// _shared/push.ts
export type PushNotification = { title: string; body: string; data: { url: '/friends' } };
export interface TokenStore {
  listTokens(userIds: string[]): Promise<string[]>;
  deleteTokens(tokens: string[]): Promise<void>;
}
export interface PushSender {
  /** Best effort: never throws, never blocks the caller for more than ~3 s. */
  notifyUsers(userIds: string[], n: PushNotification): Promise<{ sent: number; removed: number }>;
}
export function createSupabaseTokenStore(admin: SupabaseClient): TokenStore;
export function createExpoPushSender(opts: {
  tokens: TokenStore;
  fetch?: typeof fetch;
  accessToken?: string | null; // Expo "enhanced push security" token, optional (🧑 H12)
}): PushSender;
```

The Expo push service: `POST https://exp.host/--/api/v2/push/send` with `Content-Type`, `Accept`, `Accept-Encoding: gzip, deflate`, and optionally `Authorization: Bearer`; at most 100 messages per request; `channelId: 'default'`. Delete tokens whose ticket has `details.error === 'DeviceNotRegistered'`. Receipt checks (about 15 min later) wait for the Phase 3 sweep.

App: `registerPushToken(userId)` / `unregisterPushToken()` in `src/lib/push.ts`.

### Steps

- [ ] **Step 1: Failing unit tests** (`api/push.test.ts`, fake `fetch` + in-memory `TokenStore`): 250 tokens → 3 requests (100/100/50); no tokens → no fetch; a `DeviceNotRegistered` ticket → that token is deleted and `removed` = 1; Expo 500 / a network error / a timeout → resolves with `sent: 0` and doesn't throw; the access token header is sent only when configured; the payload carries `title`, `body`, `data.url`, `channelId`, `sound: 'default'`.
- [ ] **Step 2: Failing integration assertion.** In `integration/friends.test.ts`, `depsFor(stack, { push: recordingPush() })`: a new request → exactly one call `notifyUsers([bob.id], { title: 'Friend request', body: '@<alice> wants to be friends', data: { url: '/friends' } })`; a duplicate request → no second call; a mutual auto-accept → no call.
- [ ] **Step 3: Implement** `_shared/push.ts`, wire `push` into the deps, and in `/friends/request` call `notifyUsers` when `created` is true, after the RPC succeeds. Re-run: PASS.
- [ ] **Step 4: App registration** (Expo push setup guide, SDK 58 notifications reference):
  - `registerPushToken(userId)`: on Android, create channel `default` (`AndroidImportance.MAX`) first; `getPermissionsAsync` → `requestPermissionsAsync` if needed; `projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId`. **If the projectId is missing (0.7 not done), log a dev warning and return.** Then `getExpoPushTokenAsync({ projectId })` → `supabase.from('push_tokens').upsert({ user_id, token, platform }, { onConflict: 'user_id,token', ignoreDuplicates: true })`. RLS allows only `INSERT`, and `ignoreDuplicates` makes this `ON CONFLICT DO NOTHING`, so no `UPDATE` grant is needed.
  - `usePushRegistration()` runs once in `(tabs)/_layout.tsx`, so the permission prompt appears after onboarding, not at first launch. It subscribes `addPushTokenListener` to re-register rotated tokens.
  - `unregisterPushToken()` deletes this device's row (own-row `DELETE` under RLS). `signOut()` calls it before `supabase.auth.signOut()`.
  - Root layout: `Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) })`. `addNotificationReceivedListener` invalidates `FRIENDS_KEY`. `useLastNotificationResponse()`: on `DEFAULT_ACTION_IDENTIFIER` with `data.url === '/friends'` (an allowlist, never an arbitrary URL), navigate to the Friends tab, then `clearLastNotificationResponse()`.
- [ ] **Step 5: Verify locally** (no push is actually sent here). With a dev build on the iOS simulator (Xcode 14+ supports remote push in simulators, but sending still needs APNs credentials) or the Android emulator with Google Play services: the permission prompt appears after onboarding, a `push_tokens` row exists (Studio or `psql`), sign-out deletes it, and signing in as another user on the same device moves the row (take-over trigger).
- [ ] **Step 6: 🧑 HUMAN two-phone acceptance (1.5).** Needs H11 (and H12 if enabled), dev builds from EAS with the projectId, and the function deployed to `dev` (H6). Phone B is signed in and in the background → Phone A sends B a friend request → B gets "Friend request: @A wants to be friends" → tap → the Friends tab shows the request. Capture a screenshot or recording. Without the Apple account, use two Android phones and note it.
- [ ] **Step 7: Closing routine.** Commits: `test: add expo push sender tests`, `feat: send a push when a friend request arrives`, `feat: register expo push tokens in the app`. Tick **1.5** only after Step 6. Set the Phase 1 status to ☑ when 1.1–1.5 are all ticked.

---

## Human checkpoints

| # | When | Who | What |
|---|---|---|---|
| H0 | Before anything | A teammate | Approve this plan (§0.2), including the decisions D1–D9 and the open questions below |
| H1 | PR 1 | Two teammates | Review the migration, RLS and grants (§0.11) |
| H2 | Every PR | A reviewer | Review and merge |
| H3 | Before PR 4's device test | Team | Decide the open questions on usernames and display names (Q1–Q3) |
| H4 | Before the two-phone tests | Catcher (or the `dev` project owner) | **Hosted `dev` auth settings** in the Supabase dashboard: Magic Link and Confirm signup templates show `{{ .Token }}` (paste `supabase/templates/otp-code.html`), Email OTP length 6, OTP expiry per Q10 |
| H5 | Before the two-phone tests | A teammate who owns the provider account | **Custom SMTP for `dev`.** Supabase's default sender only mails the org's team members and allows 2 emails per hour. Create an account with an SMTP provider (e.g. Resend, Postmark, Brevo), verify a sending domain (the invite domain from H7 works), and enter the host/user/password in Dashboard → Auth → SMTP. Then set the email rate limit (Auth → Rate Limits). The agent never sees these credentials. |
| H6 | After PR 1 / PR 2 / PR 5 / PR 7 / PR 8 merge | Catcher | Apply to the hosted `dev` project: `pnpm exec supabase db push` (freezes `0001`, D7), `pnpm exec supabase functions deploy api`, `pnpm exec supabase secrets set INVITE_BASE_URL=https://<invite host>`. The agent prepares the commands; the human runs them. Then `curl https://<ref>.supabase.co/functions/v1/api/health` |
| H7 | Before PR 7's phone test | Catcher | **Domain:** claim the Namecheap domain (Student Pack), pick the static host (Q8), connect the host to the domain (DNS records, HTTPS certificate), deploy `web/`, and give the agent the hostname for `INVITE_HOST` / `INVITE_BASE_URL`. Check: `curl -sI https://<host>/.well-known/apple-app-site-association` → `200` and `content-type: application/json`, with no redirect |
| H8 | Before iOS universal links work | Apple Developer account owner (§14 #6) | Share the **Apple Team ID** (public) for `appIDs` in the AASA. EAS adds the Associated Domains capability when it builds with that team's credentials |
| H9 | Before Android App Links work | Catcher | Run `eas credentials -p android`, pick the `development` profile, and copy the **SHA-256 fingerprint** (public) into `assetlinks.json` (add the `preview` keystore's fingerprint later). Then `adb shell pm get-app-links com.versusminigames.app` shows `verified` |
| H10 | PR 7 Step 7 | Two people, two phones | Invite over iMessage/WhatsApp → friendship (1.4 accept) |
| H11 | Before PR 8's phone test | Catcher / Apple account owner | **Push credentials in EAS:** Android: create a Firebase project, generate an FCM V1 service-account key, upload it with `eas credentials` (the JSON never enters git). iOS: let EAS create the APNs key during `eas build` (needs the paid Apple account) |
| H12 | Optional | Catcher | Turn on Expo "enhanced push security", then store the access token with `supabase secrets set EXPO_ACCESS_TOKEN=…` |
| H13 | PR 8 Step 6 | Two people, two phones | A friend request triggers a push (1.5 accept) |

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| `auth.users` is missing or different under the CI `db` job (`supabase db start` only) | PR 1 Step 6 reproduces CI exactly; fixtures insert only `id, email`; the fallback is starting GoTrue in that job |
| The CLI rejects `0001_` as a migration version | PR 1 Step 5 checks with `migration list`; the fallback is timestamped names, recorded in the PR |
| Editing `0001` after it reaches the hosted `dev` project | D7: frozen after H6's first `db push`; fixes go in a new migration |
| `getClaims` behaves differently with local (possibly HS256) and hosted (asymmetric) signing keys | Integration tests run the real verifier locally; H6's hosted curl plus the two-phone tests exercise the hosted path |
| Edge Runtime env names differ from what `env.ts` expects | Fallback chain (D2); PR 2 Step 6 logs the names observed and records them in ADR 0003 |
| Legacy keys are disabled on the hosted project before we notice | We use the new keys from Phase 1 on (D2) |
| Default SMTP limits on `dev` (team-only recipients, 2 per hour) | H5 custom SMTP before any classmate signs in |
| A crash mid-write corrupts the stored session | Double-buffered slots + pointer flip (D4), with a crash test |
| A deep link is lost behind the sign-in guard | `i/[code]` sits outside every guard; the pending code persists in SecureStore and resumes after onboarding |
| iOS universal links / iOS push blocked on the Apple account | Landing page "Open in Versus" button (custom scheme); Android App Links and Android push carry the acceptance tests |
| Local simulator builds fail with an Associated Domains entitlement and no team | Entitlements are added only when `INVITE_HOST` is set (EAS profiles), never by default |
| Apple's CDN caches an old AASA | Get the AASA right before the first EAS build; re-install the app after changes; check with Apple's CDN URL (`https://app-site-association.cdn-apple.com/a/v1/<host>`) |
| A token take-over lets a user claim someone else's device token | Expo tokens are device secrets that never leave the device or our DB; the trigger only moves a token to whoever registers it |
| No rate limiting on friend requests or invites | Friends-only class app; Supabase Auth limits sign-ups. Revisit in Phase 9 hardening if abused |
| Cross-root type import (`export type *` from `supabase/`) trips Metro or ESLint | D8 fallback: a hand-kept copy of the types |
| `expo-notifications` patch is under 24 h old | Previous patch (ADR 0002 policy) |
| 8 GB RAM with the stack, simulator and Metro all running | The "Local services" table; stop the stack between sessions |
| Deleting an auth user who once accepted someone's invite fails (`invites.used_by` FK, §7 shape) | V1 has no account deletion. Tests use fresh random users and never delete; `supabase db reset` cleans local data |

## Open questions for the team (defaults apply until someone says otherwise)

| # | Question | Default in this plan |
|---|---|---|
| Q1 | Username case folding? | The server trims and lowercases, then checks `^[a-z0-9_]{3,20}$`; the app lowercases as you type |
| Q2 | Can usernames change after claiming? Reserved names (`admin`, `versus`…)? | No renames in V1 (no client grant on `username`); no reserved list |
| Q3 | Does `display_name` default to the username? | Yes: pre-filled, and the server uses the username when it's blank |
| Q4 | Invite code format? | 10 characters of lowercase Crockford base32 (50 bits) |
| Q5 | Invite expiry and reuse? | 7 days, single use (per §7's `used_by`). Multi-use group-chat links would need a schema change |
| Q6 | Two people request each other at the same time? | Asking back accepts the pending request |
| Q7 | Declining a request? | Deletes the row, so the requester can ask again; no block list in V1 |
| Q8 | Where to host `web/` (§14 #9)? | Cloudflare Pages or Netlify (both honor `_headers` / `_redirects`); GitHub Pages can't set the AASA content type |
| Q9 | Which SMTP provider, and who owns the account? | Any with a free tier; owner TBD (H5) |
| Q10 | Email OTP expiry? | Keep Supabase's 1 h default (local and hosted) |
| Q11 | Rename `EXPO_PUBLIC_SUPABASE_ANON_KEY` → `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`? | Yes (D2), in PR 3 |
| Q12 | When to ask for push permission? | Right after onboarding, on first entry to the tabs |
| Q13 | Profiles are fully readable by every signed-in user (§7). OK that `rules_accepted_version` is too? | Yes. `profiles` is defined as public fields only, and the `columns_are` test forces a privacy review before any new column |
| Q14 | Apple Developer account owner (§14 #6) | Still open; it blocks iOS universal links and iOS push, with the fallbacks above |
| Q15 | Local stack scripts: keep the lean `pnpm dev:api` next to the new `dev:api:auth` and `test:api:up`, or rename `dev:api:auth` to `dev:api` once nothing needs the lean stack? | Add both new scripts in PR 2 and keep `dev:api` unchanged; revisit at the end of Phase 1 |

## Deliberate deviations from ROADMAP §7 / §11 (for the reviewers)

1. **Phase 1 adds six service-role-only SQL functions** (D6). §7 lists only the Phase 2–3 money functions, but §5's write path ("one SQL function … one transaction") applies to every mutation.
2. **Extra constraints and indexes beyond §7's shape** (allowed: "column details can be refined in the phase plan"): `display_name` must be trimmed with no control characters; `avatar_url` must be `https://` and ≤ 512 characters; `friendships.requested_by ∈ {user_a, user_b}` and `status = 'accepted' ⇔ accepted_at`; invite code format, game/stake both-or-neither, stake a multiple of 5, `used_by`/`used_at` together and never the inviter; push token format and length; indexes on `friendships.user_b`, `invites.inviter_id` and `push_tokens.token`.
3. **The `push_tokens` take-over trigger** (`security definer`), so a device's token follows whoever signed in last.
4. **Explicit grants everywhere** (D5), including `service_role`, and a column-level `UPDATE` grant on `profiles`. `SELECT` stays table-wide (Q13).
5. **No `games` rows in Phase 1.** They stay in task 3.3, which should insert them in a migration so the hosted project gets them (`seed.sql` doesn't reach hosted).
6. **Route layout:** `onboarding.tsx` is a top-level route rather than `(auth)/onboarding.tsx`, because its guard (signed in, no profile) differs from the `(auth)` group's (signed out). Phase 1 also creates `(tabs)/profile.tsx` (from §6) for display-name editing and sign-out.
7. **`POST /invites` takes no game or stake in Phase 1.** The columns exist; task 3.5 extends the route and `accept_invite`.
8. **`verify_jwt = false` permanently, with in-code verification** (D1, ADR 0003). §5's "verifies the user's JWT" still holds.
9. **The migration-numbering rule** (D7).
10. **An HTTP error contract** (codes and statuses) for all routes; §9.6 only named 409/422 for match actions.
11. **Push receipts aren't checked in Phase 1** (tickets only); the 3.6 sweep is the natural place.
12. **The CI `functions` job now starts a lean Supabase stack** for the integration tests (job name unchanged).
13. **Vitest runs in `apps/mobile`** for pure modules (storage chunking, username and email helpers, friendship classification).
14. **Two new root scripts, `dev:api:auth` and `test:api:up`,** because the existing `pnpm dev:api` excludes GoTrue, PostgREST and Mailpit, which every Phase 1 auth test needs (Q15).

## References (checked 2026-11-07 for the pinned versions)

- Supabase email OTP (`signInWithOtp`, `verifyOtp` `type: 'email'`, Magic Link template with `{{ .Token }}`, 60 s resend, 1 h expiry): https://supabase.com/docs/guides/auth/auth-email-passwordless
- Supabase email templates: https://supabase.com/docs/guides/auth/auth-email-templates
- Supabase CLI config (`[auth.email.template.*]`, `content_path`): https://supabase.com/docs/guides/local-development/cli/config
- Supabase custom SMTP (default sender limits): https://supabase.com/docs/guides/auth/auth-smtp
- Supabase Expo tutorial (`LargeSecureStore`, the 2048-byte note): https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native
- Supabase Expo quickstart (client options): https://supabase.com/docs/guides/getting-started/quickstarts/expo-react-native
- `startAutoRefresh` / `stopAutoRefresh` with AppState: https://supabase.com/docs/reference/javascript/auth-startautorefresh
- `getClaims`: https://supabase.com/docs/reference/javascript/auth-getclaims (and `@supabase/auth-js` 2.118.0 `GoTrueClient.d.ts`)
- `auth.admin.generateLink`: https://supabase.com/docs/reference/javascript/auth-admin-generatelink
- Edge Functions auth (`withSupabase`, `verify_jwt` guidance): https://supabase.com/docs/guides/functions/auth
- Edge Functions config (`verify_jwt`, `--no-verify-jwt`): https://supabase.com/docs/guides/functions/function-configuration
- Edge Functions secrets and default env vars: https://supabase.com/docs/guides/functions/secrets
- API keys (publishable/secret, legacy deprecation, functions authorize in code): https://supabase.com/docs/guides/api/api-keys
- `@supabase/server` / middleware 1.0: https://supabase.com/llms/server.txt · https://supabase.com/changelog/supabase-middleware-1-0
- CLI v2.106.0 (`auto_expose_new_tables`, explicit grants): https://github.com/supabase/cli/releases/tag/v2.106.0
- Column-level privileges: https://supabase.com/docs/guides/database/postgres/column-level-security
- RLS (`(select auth.uid())` pattern): https://supabase.com/docs/guides/database/postgres/row-level-security
- pgTAP testing with the CLI: https://supabase.com/docs/guides/database/testing · https://supabase.com/docs/guides/local-development/testing/pgtap-extended (helpers considered and not used: they install third-party code via dbdev at test time)
- CLI `start --exclude` names and `status -o env`: https://supabase.com/docs/reference/cli/supabase-start · https://supabase.com/docs/reference/cli/supabase-status
- Expo SecureStore (SDK 58): https://docs.expo.dev/versions/v58.0.0/sdk/securestore/
- Expo URL built-ins: https://docs.expo.dev/versions/unversioned/sdk/url/
- Expo Router authentication: https://docs.expo.dev/router/advanced/authentication/
- Expo Router protected routes (`Stack.Protected`, `redirectTo` in SDK 58): https://docs.expo.dev/router/advanced/protected/
- Expo push setup: https://docs.expo.dev/push-notifications/push-notifications-setup/
- Expo push sending API: https://docs.expo.dev/push-notifications/sending-notifications/
- expo-notifications (SDK 58): https://docs.expo.dev/versions/v58.0.0/sdk/notifications/
- iOS universal links: https://docs.expo.dev/linking/ios-universal-links/ · Apple: https://developer.apple.com/documentation/xcode/supporting-associated-domains
- Android App Links: https://docs.expo.dev/linking/android-app-links/
- Hono body limit: https://hono.dev/docs/middleware/builtin/body-limit
