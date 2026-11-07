# 0001 · Sharing `game-core` between the app and the `api` Edge Function

- **Status:** Proposed
- **Date:** 2026-11-07
- **Deciders:** <teammates who approve the PR>
- **Roadmap sections affected:** §4 stack (shared code path), §5 architecture ("Shared rules"), §6 repo layout (`supabase/functions/_shared/`)

## Context

ROADMAP §5 needs one copy of the rules in `packages/game-core`, run authoritatively by the `api` Edge Function (Deno, Supabase Edge Runtime) and by the phone (Metro) for previews and the practice bot. Task 0.3 asks whether the Edge Function can import `packages/game-core/src/index.ts` directly, with no build step. `game-core` is plain TypeScript source with explicit `.ts` import extensions, and it has no dependencies.

What we found (CLI and runtime versions are the ones pinned in ADR 0002):

1. **`functions serve` mounts what the entrypoint imports, up to the git root.** Supabase CLI 3.0.0 builds the Edge Runtime container's bind mounts by walking the function's imports from its entrypoint (`buildDockerBinds` → `walkImportPaths` in [`apps/cli/src/shared/functions/deploy.ts@v3.0.0`](https://github.com/supabase/cli/blob/v3.0.0/apps/cli/src/shared/functions/deploy.ts), used by [`serve.ts`](https://github.com/supabase/cli/blob/v3.0.0/apps/cli/src/shared/functions/serve.ts); also listed in [serve's SIDE_EFFECTS.md](https://github.com/supabase/cli/blob/v3.0.0/apps/cli/src/commands/functions/serve/SIDE_EFFECTS.md): "config-declared entrypoints / import maps / static files and imports … while resolving Docker bind mounts"). Each reachable relative import inside the nearest git root is bind-mounted read-only at the same path. `packages/game-core` is inside the repo, so it is mounted.
2. **The walker is a regex over source text, comments included.** It follows any `import … from '<relative path with a dot>'` or `export … from '…'` text it finds. If a target file is missing, `functions serve` **fails to start** with `failed to read file: …`. We reproduced the regex locally: a comment containing an example `export … from './game-core.js'` line would have broken serve.
3. **`functions deploy` uploads the same walked files.** The default deploy path bundles server-side without Docker (`--use-api`). Uploaded names are anchored at the workdir, and imports outside the workdir but inside the git root still upload ([supabase/cli#6005](https://github.com/supabase/cli/pull/6005), merged 2026-08-03; the [2025-02-14 changelog](https://supabase.com/changelog/33613-deploy-edge-functions-from-cli-without-needing-docker-import-files-outside-of-supabase-directory) says `--use-api` "simplifies importing files outside the `supabase/` directory"). Our workdir is the repo root, so `packages/game-core/...` uploads with no `../` segments. CLI 3.0.0 has no `deploy --dry-run` and no `functions bundle` command, so deploy is only checked for real against the hosted `dev` project (task 0.4).
4. **Config layout.** The docs recommend one `deno.json` per function and call import maps legacy ([dependencies](https://supabase.com/docs/guides/functions/dependencies)). When `import_map` and `entrypoint` are unset, the CLI uses `supabase/functions/<name>/deno.json` and `supabase/functions/<name>/index.ts` ([CLI config](https://supabase.com/docs/guides/local-development/cli/config)), so `[functions.api]` needs only `verify_jwt`. `static_files` is limited to the functions directory, but it is for non-code assets and does not apply to imports. Shared code lives in an underscore folder such as `_shared` ([development tips](https://supabase.com/docs/guides/functions/development-tips)).
5. **Routing and handler shape.** Requests reach the function as `/api/...`, so Hono uses `basePath('/api')` ([routing](https://supabase.com/docs/guides/functions/routing)). The current docs export `export default { fetch }` ([quickstart](https://supabase.com/docs/guides/functions/quickstart)). Supabase says `Deno.serve` [still works](https://supabase.com/blog/introducing-supabase-server). We use the default export, which also means importing `index.ts` never starts a server.
6. **Lockfile.** CLI 3.0.0 runs `supabase/edge-runtime:v1.77.9` (deno_core 0.324, the Deno 2.1 line). Our Deno CLI 2.9.8 writes a v5 `deno.lock`, which the runtime downgrades to v4 on read ([edge-runtime#673](https://github.com/supabase/edge-runtime/pull/673), March 2026).

## Options considered

1. **Plan A: direct relative import (chosen, pending the live check).** `supabase/functions/_shared/game-core.ts` re-exports `../../../packages/game-core/src/index.ts`. Pros: no build step, no generated file, one source of truth, and Deno type-checks game-core itself. Cons: depends on the CLI's regex import walker for both serve mounts and deploy uploads, so every imported file must stay inside the git repo and the walker hygiene rule below applies.
2. **Plan B: esbuild bundle.** `packages/game-core/build/bundle-for-deno.mjs` writes a committed `_shared/game-core.js` (+ `.d.ts`), and CI fails on a stale bundle. Pros: everything sits inside `supabase/functions`, so it works with any bundler. Cons: a generated file, an extra dependency (esbuild 0.28.2, ADR 0002), and a build step people can forget.
3. **Resolve `@versus/game-core` as a package from Deno** (an npm or workspace specifier). Cons: the package is private and unpublished, and it is unclear whether Edge Runtime's Deno 2.1 resolves pnpm-hoisted workspace packages. Rejected.
4. **Copy the sources into `_shared/`.** Cons: the two copies drift. Rejected.

## Decision

Use **plan A**. If the live Edge Runtime check fails, switch to plan B by changing only the line in the bridge file (plan Step 4), and record the exact error here. The following rules apply:

1. **Bridge rule.** Function code imports game-core **only** through `supabase/functions/_shared/game-core.ts`. That file holds the one line `export * from '../../../packages/game-core/src/index.ts';`.
2. **`.ts`-extension rule.** Every relative import inside `packages/game-core` names the file with its `.ts` extension, for example `export { GAME_CORE_VERSION } from './version.ts';`. Deno requires this, and Metro, Vitest and `tsc` accept it (`allowImportingTsExtensions`). game-core does not use directory imports, path aliases or `index` resolution.
3. **No third-party imports in game-core.** Every import in it is a relative `.ts` file inside `packages/game-core`. A bare specifier would also have to be mapped in each function's `deno.json`.
4. **Walker hygiene.** In function code and in game-core, never write a quoted relative module path after `import`/`export` in comments or strings. The CLI follows that text, and a missing target stops `functions serve`.
5. **Repo boundary.** Anything a function imports must live inside this git repository, because the CLI's walk stops at the git root.

## Consequences

- From Phase 3 on, all game logic is reachable from both runtimes with no build step. Server tests (`deno task test`) exercise the same source files that Vitest tests.
- CI (task 0.5) runs `deno task lint`, `deno task check` and `deno task test` in `supabase/functions/api`, alongside the root `pnpm lint && pnpm typecheck && pnpm test`.
- `[functions.api] verify_jwt = false` is for Phase 0 only. The Phase 1 plan turns it back on, or keeps a JWT-less `/health`.
- Phones reach the local stack at `http://127.0.0.1:54321/functions/v1/api` (iOS simulator) and `http://10.0.2.2:54321/functions/v1/api` (Android emulator). Android cleartext HTTP is enabled only when `APP_VARIANT` is unset or `development` (`expo-build-properties` `android.usesCleartextTraffic`, [SDK 58 docs](https://docs.expo.dev/versions/v58.0.0/sdk/build-properties/)). iOS needs no change: the generated `Info.plist` already sets `NSAllowsLocalNetworking`.
- `supabase/functions/api/deno.lock` is committed so npm and JSR integrity is pinned. If the live runtime rejects it, delete it and set `"lock": false` in `deno.json`, then note that here. (Not needed: edge-runtime v1.77.9 accepted the v5 lockfile on 2026-11-07.)
- The Supabase CLI walker and its git-root boundary are implementation details of CLI 3.0.0. A CLI upgrade (ADR 0002 policy) must re-run the live check below.

## Verification

Done on 2026-11-07 on branch `feat/shared-code-spike`:

- **Deno, in `supabase/functions/api`:** `deno task lint` reports "Checked 6 files", `deno task check` passes, and `deno task test` reports "ok | 3 passed | 0 failed". The test was written first and failed with `TS2307 Cannot find module …/app.ts`.
- **Deno module graph** (`deno info index.ts`): `index.ts → app.ts → routes/health.ts → ../../_shared/game-core.ts → packages/game-core/src/index.ts → version.ts`.
- **CLI walker, simulated** with the CLI 3.0.0 regex from the `api` entrypoint: 7 files reached, including `packages/game-core/src/index.ts` and `version.ts`, and 0 missing.
- **Metro:** `expo export --platform ios` and `--platform android` (production, Hermes) both succeed with 1155 and 1149 modules. Dev, unminified exports (`--dev --no-minify --no-bytecode`) contain the module `"../../packages/game-core/src/version.ts"` with `GAME_CORE_VERSION = '0.1.0'`, the `src/app/debug.tsx` route and the inlined `EXPO_PUBLIC_API_URL`. In the production bundles the debug screen is gone (`__DEV__` is false).
- **Expo config:** `expo config --type introspect` gives `android:usesCleartextTraffic="true"` with no `APP_VARIANT` and `"false"` with `APP_VARIANT=production`. An unknown variant throws.
- **Repo checks:** `pnpm lint && pnpm typecheck && pnpm test && pnpm format:check` pass.

- **Live Edge Runtime (plan A confirmed).** Local Supabase was started with `pnpm exec supabase start -x gotrue,realtime,storage-api,imgproxy,mailpit,postgrest,postgres-meta,studio,logflare,vector,supavisor`, which leaves Postgres, Kong and edge-runtime v1.77.9. Then `pnpm exec supabase functions serve api --no-verify-jwt` ran:
  ```
  $ curl -s http://127.0.0.1:54321/functions/v1/api/health
  {"status":"ok","api":"0.1.0","gameCore":"0.1.0"}
  $ curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:54321/functions/v1/api/nope
  404
  ```
  The runtime accepted the committed v5 `deno.lock` and the `export default { fetch }` handler. No esbuild fallback is needed.
- **iOS simulator.** The dev build on the iPhone 17 (iOS 26.5), with `EXPO_PUBLIC_API_URL=http://127.0.0.1:54321/functions/v1/api`, shows bundled 0.1.0, server 0.1.0 and "✅ versions match". Screenshot: `docs/evidence/phase-0/0.3-ios-debug-versions-match.png`. This check found a layout bug: the rows rendered under the translucent iOS 26 header. The fix is a `ScrollView` with `contentInsetAdjustmentBehavior="automatic"`.

Still to do:

- The debug screen on the Android emulator (waits on the Android Studio setup, the same blocker as task 0.1).
- `supabase functions deploy api` to the hosted `dev` project and a `curl` of `/health` there (task 0.4, done by a human).
