# Phase 0 · Foundations: Implementation Plan

> **For agentic workers:** Execute this plan task by task (superpowers:executing-plans or superpowers:subagent-driven-development). Steps use checkbox (`- [ ]`) syntax. **Do not start any step until a teammate has approved this plan (ROADMAP §0.2).** Steps marked 🧑 **HUMAN** must be done by a person. The agent stops, says what is needed, and waits. The agent never creates accounts, signs in, or enters credentials.

**Goal:** Stand up the monorepo, toolchain, shared-code path, dev environment, CI and build/monitoring pipeline, so that Phase 1 onward can build features against a green, reproducible baseline.

**Architecture:** A pnpm workspace with three code roots: `apps/mobile` (Expo + Expo Router), `packages/game-core` (pure TypeScript, Vitest) and `supabase/` (Postgres migrations + a single Deno `api` Edge Function on Hono). `game-core` is written as plain `.ts` source with explicit `.ts` import extensions so that Metro, Vitest and Deno can all consume the same files without a build step. If Deno can't reach the workspace package, an esbuild bundle in `supabase/functions/_shared/` is the fallback (task 0.3).

**Tech stack:** TypeScript (strict) · pnpm workspaces (`node-linker=hoisted`) · Expo SDK (latest stable at kickoff) + Expo Router + `expo-dev-client` · Vitest · Supabase CLI · Deno · Hono · ESLint (flat config) + Prettier · GitHub Actions · EAS Build · Sentry.

**Spec:** `ROADMAP.md` §0–§10, plus §11 Phase 0 (tasks 0.1–0.7). `CLAUDE.md` is the quick reference.

## Global constraints (ROADMAP §3, applied to Phase 0)

- No real money. No Stripe SDK, keys or code anywhere in the repo (§3.1).
- `game-core` is pure and deterministic: no React, no Supabase, no `Math.random`, no `Date.now`, no `any` (§3.8, §3.14). Phase 0 enforces this with lint rules.
- TypeScript `strict: true` in every package (§3.14).
- No secrets in git. The app reads `.env.local`, functions read `supabase secrets`, and the service-role key never ships in the app (§0.10).
- Distribution: dev builds, TestFlight internal and EAS internal only (§3.12).
- Library versions come from official docs or registries at execution time, never from memory (§0.8), and are pinned in ADR 0002.
- **Off-limits paths in Phase 0** (a teammate owns them): `scripts/`, `content/`, `.github/pull_request_template.md`, `docs/decisions/0000-template.md`, `docs/spec/`. Nothing in this plan creates or edits them. Root configs (ESLint globs, workspace globs) must not break when that teammate adds files there (see Task 0.1, "Coordination").
- Work only on feature branches. Never push to `main`. Every PR has a human reviewer.

## Definition of done for Phase 0

1. `pnpm install && pnpm lint && pnpm typecheck && pnpm test` pass on a clean clone.
2. The app boots in a development build on an iOS simulator and an Android emulator.
3. `curl http://127.0.0.1:54321/functions/v1/api/health` and the app's debug screen show the same `game-core` version.
4. CI is green on a PR.
5. Plus the per-task acceptance criteria in ROADMAP §11 Phase 0 (0.4 Codespace in under 15 min, 0.7 device builds + Sentry test error). Where 0.7 is blocked on the Apple account, see the fallback in Task 0.7.

---

## PR map and order

| Order | PR / branch | Tasks | Depends on | Notes |
|---|---|---|---|---|
| 0 | `docs/phase-0-plan` | this plan | none | 🧑 Teammate approves → merge. Gate for everything below. |
| 1 | `chore/scaffold` (a) | 0.1 + 0.2 | PR 0 | Monorepo, lint/typecheck/test, ADR 0002 |
| 2 | `feat/shared-code-spike` (b) | 0.3 | PR 1 | The riskiest unknown. Do it immediately after (a). ADR 0001 |
| 3 | `chore/devcontainer` (c) | 0.4 | PR 2 | Can be done in parallel with (d) |
| 4 | `ci/github-actions` (d) | 0.5 | PR 2 | 🧑 Branch protection after the first green run |
| 5 | `chore/eas-sentry` (e) | 0.7 | PR 2 | Several 🧑 steps (Expo, Sentry, Apple) |

0.6 is owned by a teammate (PR template, ADR template, PDFs). `CLAUDE.md` and `PROMPT_LOG.md` already exist. This plan only *uses* the ADR template once it lands. If ADR 0001/0002 are written before `docs/decisions/0000-template.md` exists, use the standard Context / Decision / Consequences / Status headings and re-align them when the template lands.

### Every PR's closing routine (runs at the end of each task group)

- [ ] `pnpm lint && pnpm typecheck && pnpm test`; paste the output into the chat and the PR description. Add `supabase test db` when SQL changed and `deno task test` (in `supabase/functions`) when function code changed.
- [ ] Tick the task box(es) in `ROADMAP.md` §11 and set the Phase 0 status row to ◐ (or ☑ at the end).
- [ ] Append a `PROMPT_LOG.md` entry (Appendix B).
- [ ] Update `CLAUDE.md` → **Current status** and **Commands**.
- [ ] Conventional Commit(s), push the branch, open the PR with the Appendix C checklist in the body.
- [ ] 🧑 **HUMAN:** review and merge.

---

## Step 0 · Prerequisites check (before Task 0.1, no installs)

The agent only *checks* here. It installs nothing global without asking.

- [ ] **Step 0.1: Probe the toolchain**

```bash
node --version; corepack --version; pnpm --version
docker --version && docker info --format '{{.ServerVersion}}'
supabase --version
deno --version
xcodebuild -version; xcrun simctl list devices available | head -20
xcode-select -p
"$ANDROID_HOME/emulator/emulator" -list-avds || ls ~/Library/Android/sdk
java -version
git config user.name; git config user.email
```

- [ ] **Step 0.2: Report.** Show a table of tool → found version → required (Node: current LTS line; pnpm via Corepack; Docker running; Supabase CLI; Deno 2.x; Xcode + at least one iOS simulator runtime; Android SDK + at least one AVD; JDK 17 for Android builds).
- [ ] **Step 0.3:** 🧑 **HUMAN:** approve installing anything missing (e.g. `brew install supabase/tap/supabase deno`, Docker Desktop, Android Studio + AVD, an Xcode simulator runtime). Xcode, Android Studio and Docker Desktop installs are done by the human.

---

## Task 0.1 · Monorepo scaffold (PR a)

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `.nvmrc`, `.editorconfig`, `.prettierrc.json`, `.prettierignore`, `eslint.config.mjs`, `tsconfig.base.json`, `.gitignore`, `.env.example`
- Create: `packages/game-core/{package.json,tsconfig.json,vitest.config.ts,src/index.ts,src/version.ts,test/version.test.ts}`
- Create: `apps/mobile/` from the Expo template (`app/`, `app.json` → `app.config.ts`, `package.json`, `tsconfig.json`, `metro.config.js`), plus `apps/mobile/.env.example`
- Create: `supabase/config.toml` (via `supabase init`), `supabase/tests/database/000_smoke.test.sql`
- Modify: `README.md` (one-paragraph overview; full quickstart in 0.4)

**Interfaces:**
- Produces: `@versus/game-core` workspace package exporting `GAME_CORE_VERSION: string` from `src/index.ts`.
- Produces: root scripts `lint`, `typecheck`, `test`, `format`, `format:check`.
- Produces: the import convention for `game-core`: relative imports use explicit `.ts` extensions (`export * from './version.ts'`). Deno requires this, and Metro and Vitest accept it. This is what makes Task 0.3's direct-import path possible.

### Steps

- [ ] **Step 1: Root workspace files**

`package.json` (version numbers for `packageManager` and devDependencies are filled with the versions resolved in Step 7 and recorded in ADR 0002):

```json
{
  "name": "versus-minigames",
  "private": true,
  "packageManager": "pnpm@<resolved in Step 7>",
  "engines": { "node": ">=<current LTS major>" },
  "scripts": {
    "lint": "eslint . --max-warnings=0",
    "typecheck": "pnpm -r --if-present typecheck",
    "test": "pnpm -r --if-present test",
    "format": "prettier --write .",
    "format:check": "prettier --check ."
  }
}
```

> The angle-bracket values above are the *only* deferred values in this plan. They are resolved by command in Step 7, not chosen by hand.

`pnpm-workspace.yaml`:

```yaml
packages:
  - apps/*
  - packages/*
```

`.npmrc`:

```
node-linker=hoisted
```

`.nvmrc`: the current Node LTS major (e.g. `24`, resolved in Step 7).

`.editorconfig`: 2-space indent, LF, UTF-8, final newline, trim trailing whitespace (except `*.md`).

`.prettierrc.json`: `{ "singleQuote": true, "trailingComma": "all", "printWidth": 100 }`. `.prettierignore`: `pnpm-lock.yaml`, `supabase/functions/_shared/game-core.js`, `apps/mobile/ios`, `apps/mobile/android`, `ROADMAP.md`, `CLAUDE.md`, `PROMPT_LOG.md`, `scripts/`, `content/`, `docs/spec/`. The last few avoid churning other people's files.

`tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "exactOptionalPropertyTypes": true,
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "allowImportingTsExtensions": true,
    "noEmit": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  }
}
```

- [ ] **Step 2: `.gitignore` (secrets and generated files)**

```gitignore
# deps / build
node_modules/
dist/
coverage/
*.tsbuildinfo
.turbo/

# Expo / RN (CNG: native dirs are generated by prebuild)
apps/mobile/.expo/
apps/mobile/ios/
apps/mobile/android/
apps/mobile/web-build/
apps/mobile/expo-env.d.ts

# env + secrets
.env
.env.*
!.env.example
*.local

# Supabase local state
supabase/.branches/
supabase/.temp/
supabase/.env
supabase/functions/.env
supabase/functions/**/.env

# EAS / Apple / Android signing
credentials.json
*.p8
*.p12
*.mobileprovision
*.jks
*.keystore
google-services.json
GoogleService-Info.plist

# Sentry
.sentryclirc
sentry.properties

# OS / editors
.DS_Store
.idea/
```

`.env.example` (root) and `apps/mobile/.env.example`: keys only, no values: `EXPO_PUBLIC_SUPABASE_URL=`, `EXPO_PUBLIC_SUPABASE_ANON_KEY=`, `EXPO_PUBLIC_API_URL=`, `EXPO_PUBLIC_SENTRY_DSN=`.

- [ ] **Step 3: `packages/game-core`: test first**

`packages/game-core/test/version.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { GAME_CORE_VERSION } from '../src/index.ts';
import pkg from '../package.json' with { type: 'json' };

describe('GAME_CORE_VERSION', () => {
  it('matches package.json version', () => {
    expect(GAME_CORE_VERSION).toBe(pkg.version);
  });
  it('is semver', () => {
    expect(GAME_CORE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
```

Run: `pnpm --filter @versus/game-core test`. Expected: FAIL (cannot resolve `../src/index.ts`).

- [ ] **Step 4: `game-core` implementation**

`packages/game-core/package.json`:

```json
{
  "name": "@versus/game-core",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": {
    "typecheck": "tsc -p tsconfig.json",
    "test": "vitest run"
  }
}
```

`packages/game-core/tsconfig.json`: `{ "extends": "../../tsconfig.base.json", "compilerOptions": { "lib": ["ES2022"], "types": [], "resolveJsonModule": true }, "include": ["src", "test"] }`. Leaving `DOM` and `node` out of `lib`/`types` means accidental platform API use fails typecheck.

`packages/game-core/src/version.ts`:

```ts
/** Keep in sync with package.json "version"; enforced by test/version.test.ts. */
export const GAME_CORE_VERSION = '0.1.0';
```

`packages/game-core/src/index.ts`:

```ts
export { GAME_CORE_VERSION } from './version.ts';
```

`packages/game-core/vitest.config.ts`: `defineConfig({ test: { include: ['test/**/*.test.ts'] } })`.

Run: `pnpm --filter @versus/game-core test`. Expected: PASS (2 tests).

- [ ] **Step 5: Expo app**

```bash
pnpm dlx create-expo-app@latest apps/mobile --template default --no-install
```

Then in `apps/mobile`:
- Set `"name": "@versus/mobile"`, add `"@versus/game-core": "workspace:*"`, and add scripts `"typecheck": "tsc --noEmit"`, `"start": "expo start --dev-client"`, `"ios": "expo run:ios"`, `"android": "expo run:android"`.
- Strip template demo screens down to `app/_layout.tsx` + `app/index.tsx` (a placeholder "Versus" screen).
- `tsconfig.json`: `{ "extends": "expo/tsconfig.base", "compilerOptions": { "strict": true, "noUncheckedIndexedAccess": true, "allowImportingTsExtensions": true, "paths": { "@/*": ["./src/*"] } }, "include": ["**/*.ts", "**/*.tsx", ".expo/types/**/*.ts", "expo-env.d.ts"] }`
- Convert `app.json` → `app.config.ts` (lets 0.7 read env vars). Set `scheme: "versus"`, `ios.bundleIdentifier: "com.versusminigames.app"`, `android.package: "com.versusminigames.app"`. 🧑 **HUMAN:** confirm the bundle id (it is hard to change after TestFlight).
- Install SDK-matched native deps so they are pinned now (§4):

```bash
cd apps/mobile
pnpm dlx expo install expo-dev-client expo-router react-native-reanimated \
  react-native-gesture-handler @shopify/react-native-skia \
  @supabase/supabase-js @tanstack/react-query zustand expo-secure-store
```

- `metro.config.js`: start from `expo/metro-config`'s `getDefaultConfig(__dirname)`. Current SDKs auto-detect monorepos, so add `watchFolders`/`nodeModulesPaths` only if the boot in Step 9 fails. Check the Expo monorepo guide for the resolved SDK first (§0.8).

- [ ] **Step 6: Lint config**

`eslint.config.mjs` (flat config, `typescript-eslint` + `eslint-config-expo` flat export for the app):

```js
import tseslint from 'typescript-eslint';
import expoConfig from 'eslint-config-expo/flat.js';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', 'apps/mobile/{ios,android,.expo}/**',
              'supabase/functions/**', 'scripts/**', 'content/**'] },
  ...tseslint.configs.strict,
  { files: ['apps/mobile/**/*.{ts,tsx}'], extends: [expoConfig] },
  {
    // §3.8 / §3.14: game-core purity, enforced by the linter
    files: ['packages/game-core/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Use rng.ts (seeded).' },
        { object: 'Date', property: 'now', message: 'Pass time in via ActionContext.' }],
      'no-restricted-globals': ['error', 'fetch', 'window', 'document', 'performance'],
      'no-restricted-imports': ['error', { patterns: ['react', 'react-*', '@supabase/*', 'expo*'] }],
      'no-restricted-syntax': ['error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'No wall-clock time in game-core.' }],
    },
  },
);
```

`supabase/functions/**` is linted by `deno lint` (Task 0.3), not ESLint. `scripts/**` and `content/**` are ignored until their owner opts in. See Coordination below.

- [ ] **Step 7: Install and resolve versions**

```bash
corepack enable && corepack use pnpm@latest
pnpm add -Dw typescript typescript-eslint eslint eslint-config-expo prettier vitest
pnpm install
pnpm ls -r --depth 0     # resolved versions: input for ADR 0002 (not committed)
```

- [ ] **Step 8: Supabase init + pgTAP smoke test**

```bash
supabase init     # creates supabase/config.toml; answer "no" to IDE settings prompts
```

`supabase/tests/database/000_smoke.test.sql`:

```sql
begin;
select plan(1);
select has_extension('pgtap', 'pgtap extension is available');
select * from finish();
rollback;
```

Run: `supabase start && supabase test db`. Expected: `All tests successful`. (Proves the pgTAP harness works before Phase 1 adds migrations.)

- [ ] **Step 9: Verify 0.1 acceptance**

```bash
pnpm install && pnpm lint && pnpm typecheck && pnpm test
cd apps/mobile && pnpm ios        # expo run:ios → dev build on simulator
cd apps/mobile && pnpm android    # expo run:android → dev build on emulator
```

Expected: all four root commands exit 0. The placeholder screen renders on both. Capture a screenshot of each for the PR.

- [ ] **Step 10: Negative check of the purity lint.** Temporarily add `Math.random()` to `game-core/src/index.ts`, run `pnpm lint`, confirm it fails with "Use rng.ts (seeded).", then revert. Record this in the PR description.

**Coordination:** the workspace globs (`apps/*`, `packages/*`) don't include `scripts/`. If the teammate's trivia scripts need a `package.json`, they add `scripts` to `pnpm-workspace.yaml` and remove `scripts/**` from the ESLint ignores in their own PR. Flag this to them when PR (a) opens.

## Task 0.2 · Versions ADR (PR a, same branch)

**Files:** Create `docs/decisions/0002-versions.md`.

- [ ] **Step 1: Look up current stable versions from official sources** (web search / docs / `npm view <pkg> version`), not memory: Node LTS line, pnpm, Expo SDK (and the React / React Native it pins), expo-router, `@shopify/react-native-skia`, `react-native-reanimated`, `react-native-gesture-handler`, `@supabase/supabase-js`, Supabase CLI, Supabase Edge Runtime's Deno version, Deno CLI, Hono, TypeScript, Vitest, ESLint, `@sentry/react-native` (pinned in 0.7), `eas-cli`.
- [ ] **Step 2: Cross-check** each against what `pnpm ls` resolved in 0.1 Step 7. For Expo-managed native packages, the version `expo install` picked wins (it is the SDK-compatible one). Note any mismatch.
- [ ] **Step 3: Write the ADR**: Context (§0.8, §4) · Decision (a table: package, pinned version, source URL checked, date checked 2026-11-xx) · Upgrade policy (Expo SDK upgrades only via a new ADR; patch bumps allowed via PR) · Consequences (docs to consult for each library at that version) · Status: Proposed → Accepted on merge.
- [ ] **Step 4: Make the pins real.** Use exact versions (no `^`) in root `devDependencies`, `packageManager` with the pnpm version, `.nvmrc`, and Deno/Supabase CLI versions in the CI file (0.5) and devcontainer (0.4).
- [ ] **Step 5: Closing routine** (see top). Commits: `chore: scaffold pnpm monorepo with expo app, game-core and supabase` and `docs: add ADR 0002 pinned versions`.

---

## Task 0.3 · Shared-code spike (PR b): critical

**Question to answer:** can the Supabase Edge Function (served locally by `supabase functions serve` and deployed by `supabase functions deploy`) import `packages/game-core/src/index.ts` directly?

**Files:**
- Create: `supabase/functions/api/index.ts` (entry: `Deno.serve(app.fetch)`)
- Create: `supabase/functions/api/app.ts` (Hono app, testable without a server)
- Create: `supabase/functions/api/routes/health.ts`
- Create: `supabase/functions/api/app.test.ts`
- Create: `supabase/functions/api/deno.json` (imports map + tasks)
- Create: `supabase/functions/_shared/game-core.ts` (the single bridge module every function imports)
- Modify: `supabase/config.toml` (`[functions.api]` block, `verify_jwt = false` **for `/health` only in Phase 0**; Phase 1 switches it to true and moves `/health` behind it or keeps a JWT-less route, recorded in the Phase 1 plan)
- Create: `apps/mobile/app/debug.tsx`, `apps/mobile/src/api/health.ts`
- Create: `docs/decisions/0001-shared-code.md`
- Create: `supabase/functions/api/version.ts` (`API_VERSION`)
- Fallback only: `packages/game-core/build/bundle-for-deno.mjs`, `supabase/functions/_shared/game-core.js` (+ `.d.ts`)

> **Note on the fallback build script location:** `scripts/` is off-limits, so the fallback bundler lives at `packages/game-core/build/bundle-for-deno.mjs` and runs as `pnpm --filter @versus/game-core bundle:deno`.

**Interfaces:**
- Produces (server): `GET /functions/v1/api/health` → `200 { "status": "ok", "api": "<api version>", "gameCore": "<GAME_CORE_VERSION>" }`.
- Produces (server): `supabase/functions/_shared/game-core.ts` re-exports everything from game-core. **All function code imports game-core only through this file**, so switching between plan A and plan B touches one line.
- Produces (app): `fetchHealth(): Promise<{ status: 'ok'; api: string; gameCore: string }>` in `apps/mobile/src/api/health.ts`, reading `process.env.EXPO_PUBLIC_API_URL`.

### Steps

- [ ] **Step 1: Failing Deno test**

`supabase/functions/api/app.test.ts`:

```ts
import { assertEquals } from 'jsr:@std/assert';
import { app } from './app.ts';
import { GAME_CORE_VERSION } from '../_shared/game-core.ts';

Deno.test('GET /api/health returns ok + game-core version', async () => {
  const res = await app.request('/api/health');
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.status, 'ok');
  assertEquals(body.gameCore, GAME_CORE_VERSION);
});
```

Run: `cd supabase/functions/api && deno test --allow-read`. Expected: FAIL (module not found).

- [ ] **Step 2: Plan A, direct import**

`supabase/functions/_shared/game-core.ts`:

```ts
export * from '../../../packages/game-core/src/index.ts';
```

`supabase/functions/api/deno.json`:

```json
{
  "imports": { "hono": "npm:hono@<ADR 0002>", "hono/": "npm:/hono@<ADR 0002>/" },
  "tasks": { "test": "deno test --allow-read --allow-env --allow-net" }
}
```

`supabase/functions/api/app.ts` (Supabase serves the function under `/api`, so Hono uses `basePath('/api')`, per Supabase's Hono guide):

```ts
import { Hono } from 'hono';
import { health } from './routes/health.ts';

export const app = new Hono().basePath('/api');
app.route('/health', health);
```

`version.ts` (kept separate so routes never import `app.ts`, which avoids a circular import):

```ts
export const API_VERSION = '0.1.0';
```

`routes/health.ts`:

```ts
import { Hono } from 'hono';
import { GAME_CORE_VERSION } from '../../_shared/game-core.ts';
import { API_VERSION } from '../version.ts';

export const health = new Hono().get('/', (c) =>
  c.json({ status: 'ok', api: API_VERSION, gameCore: GAME_CORE_VERSION }));
```

`index.ts`:

```ts
import { app } from './app.ts';
Deno.serve(app.fetch);
```

Run the test (Step 1). Expected: PASS.

- [ ] **Step 3: Plan A, the real runtime**. Unit tests run in local Deno, but the gate is the Edge Runtime:

```bash
supabase start
supabase functions serve api --no-verify-jwt     # terminal 1
curl -s http://127.0.0.1:54321/functions/v1/api/health   # terminal 2
```

Expected: `{"status":"ok","api":"0.1.0","gameCore":"0.1.0"}`.
Then check deploy bundling without deploying: `supabase functions deploy api --dry-run` if the resolved CLI supports it, otherwise inspect `supabase functions bundle`/`deploy --debug` per the CLI docs at the pinned version. **Plan A passes only if both serve and bundle succeed.** (Risk: the serve container may only mount `supabase/functions`, so `../../../packages` would not exist inside it.)

- [ ] **Step 4: Plan B, only if Step 3 fails.** Bundle with esbuild into a committed JS file.

`packages/game-core/build/bundle-for-deno.mjs`:

```js
import { build } from 'esbuild';
await build({
  entryPoints: ['packages/game-core/src/index.ts'],
  outfile: 'supabase/functions/_shared/game-core.js',
  bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
  banner: { js: '// GENERATED by packages/game-core/build/bundle-for-deno.mjs. Do not edit.' },
});
```

Plus a `game-core.d.ts` emitted with `tsc --declaration --emitDeclarationOnly` next to it (or a `// @ts-self-types` header), so Deno type-checks callers. Change `_shared/game-core.ts` to `export * from './game-core.js';`. Add root script `"bundle:deno"` and a CI step (0.5) that runs it and fails on `git diff --exit-code supabase/functions/_shared/game-core.js` (stale-bundle guard). Re-run Steps 1 and 3.

- [ ] **Step 5: App side: Metro import + debug screen**

`apps/mobile/src/api/health.ts`:

```ts
export type Health = { status: 'ok'; api: string; gameCore: string };

export async function fetchHealth(): Promise<Health> {
  const base = process.env.EXPO_PUBLIC_API_URL;
  if (!base) throw new Error('EXPO_PUBLIC_API_URL is not set');
  const res = await fetch(`${base}/health`);
  if (!res.ok) throw new Error(`health ${res.status}`);
  return (await res.json()) as Health;
}
```

`apps/mobile/app/debug.tsx` shows: `game-core (bundled in app): {GAME_CORE_VERSION}`, `game-core (server): {health.gameCore}`, `api: {health.api}`, and a ✅/❌ "versions match" line. Link to it from `app/index.tsx` in `__DEV__` builds only.

`apps/mobile/.env.local` (git-ignored, created locally, not committed):
- iOS simulator: `EXPO_PUBLIC_API_URL=http://127.0.0.1:54321/functions/v1/api`
- Android emulator: `EXPO_PUBLIC_API_URL=http://10.0.2.2:54321/functions/v1/api`

Android blocks cleartext HTTP by default. Allow it for dev builds only via `expo-build-properties` (`android.usesCleartextTraffic: true`), gated in `app.config.ts` on `APP_VARIANT === 'development'`. Check the expo-build-properties docs for the pinned SDK.

- [ ] **Step 6: Verify acceptance.** With `functions serve` running, open the debug screen on the iOS simulator and the Android emulator. Both lines show the same version and the match line is ✅. Screenshots and the `curl` output go in the PR.
- [ ] **Step 7: ADR 0001** `docs/decisions/0001-shared-code.md`: the question, plan A result (with the exact error if it failed), the chosen approach, the `_shared/game-core.ts` bridge rule, the `.ts`-extension import rule for game-core, the stale-bundle guard (if B), and consequences for Phase 3+ (all game logic is reachable from both runtimes).
- [ ] **Step 8: Closing routine.** Run `deno lint && deno check index.ts && deno task test` in `supabase/functions/api` as well. Commits: `test: add health route test`, `feat: add api edge function with /health and game-core bridge`, `feat: add mobile debug screen showing game-core versions`, `docs: add ADR 0001 shared code`.

---

## Task 0.4 · Dev environment (PR c)

**Files:**
- Create: `.devcontainer/devcontainer.json`, `.devcontainer/post-create.sh`
- Modify: `README.md` (Quickstart: local Mac, Codespaces, phones → hosted dev)
- Create: `docs/dev-environments.md` (local vs hosted `dev`, how phones connect)

### Steps

- [ ] **Step 1: `devcontainer.json`** (feature ids and image tag verified against containers.dev at execution):

```jsonc
{
  "name": "versus-minigames",
  "image": "mcr.microsoft.com/devcontainers/typescript-node:<Node LTS major from ADR 0002>",
  "features": {
    "ghcr.io/devcontainers/features/docker-in-docker:2": {},
    "ghcr.io/devcontainers-community/features/deno:1": { "version": "<ADR 0002>" },
    "ghcr.io/devcontainers-extra/features/supabase-cli:1": { "version": "<ADR 0002>" }
  },
  "hostRequirements": { "cpus": 4, "memory": "8gb" },
  "forwardPorts": [54321, 54323, 8081],
  "postCreateCommand": "bash .devcontainer/post-create.sh",
  "customizations": { "vscode": { "extensions": [
    "dbaeumer.vscode-eslint", "esbenp.prettier-vscode", "denoland.vscode-deno", "expo.vscode-expo-tools"
  ], "settings": { "deno.enablePaths": ["supabase/functions"] } } }
}
```

`post-create.sh`: `corepack enable && pnpm install --frozen-lockfile && supabase --version && deno --version`.

Native simulator builds can't run in a Codespace. The README says so: Codespaces are for backend, `game-core` and tests. App work happens on a Mac or Linux laptop.

- [ ] **Step 2: README Quickstart**: prerequisites, `pnpm install`, `supabase start`, `pnpm test`, `supabase test db`, `deno task test` in `supabase/functions/api`, `functions serve`, running the app on simulator/emulator, and the `.env.local` values from 0.3 Step 5.
- [ ] **Step 3:** 🧑 **HUMAN: create the hosted `dev` Supabase project** (dashboard, team org, a region near the team). Then the human, not the agent:
  - puts `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` / `EXPO_PUBLIC_API_URL` for `dev` into their own `apps/mobile/.env.local` and shares them with the team out of band (password manager), never in git;
  - runs `supabase link --project-ref <ref>` and `supabase functions deploy api` (the agent can prepare the commands);
  - keeps the service-role key out of the app entirely.
  The agent writes `docs/dev-environments.md` describing this flow with no real values.
- [ ] **Step 4: Verify** that `curl https://<ref>.supabase.co/functions/v1/api/health` returns the same `gameCore` version (🧑 the human runs it or shares the URL).
- [ ] **Step 5:** 🧑 **HUMAN (acceptance):** a teammate who has never touched the repo opens a Codespace on the PR branch, runs `supabase start && pnpm test && supabase test db`, and times it (target < 15 min). Record the time in the PR.
- [ ] **Step 6: Closing routine.** Commit: `chore: add codespaces devcontainer and readme quickstart`.

---

## Task 0.5 · CI (PR d)

**Files:** Create `.github/workflows/ci.yml`. (Do **not** touch `.github/pull_request_template.md`; the teammate owns it.)

### Steps

- [ ] **Step 1: Workflow** (action major versions verified against each action's README at execution):

```yaml
name: CI
on:
  pull_request:
  push: { branches: [main] }
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }

jobs:
  js:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4          # reads packageManager
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm format:check
      - run: pnpm lint
      - run: pnpm typecheck
      - run: pnpm test
      # Plan B only:
      # - run: pnpm bundle:deno && git diff --exit-code supabase/functions/_shared/game-core.js

  functions:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: supabase/functions/api } }
    steps:
      - uses: actions/checkout@v4
      - uses: denoland/setup-deno@v2
        with: { deno-version: <ADR 0002> }
      - run: deno lint
      - run: deno check index.ts
      - run: deno task test

  db:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
        with: { version: <ADR 0002> }
      - run: supabase db start
      - run: supabase test db
```

- [ ] **Step 2:** Push the branch and open the PR. Expected: all three jobs green. Paste the run URL in the PR.
- [ ] **Step 3: Prove CI catches failures.** In a throwaway commit on the branch, break one `game-core` test, push, confirm `js` goes red, then revert the commit. Note the run URLs.
- [ ] **Step 4:** 🧑 **HUMAN (repo settings, ask first):** after the PR is green, the agent proposes this exact branch-protection config for `main`, and the human applies it in GitHub Settings or approves the agent running it with `gh api`: require a PR, 1 approving review, dismiss stale approvals, required status checks `js`, `functions`, `db`, branches up to date, no force-push, no deletion. The agent changes nothing on GitHub without an explicit yes in chat.
- [ ] **Step 5: Closing routine.** Commit: `ci: add github actions for lint, typecheck, tests, pgtap and deno`.

---

## Task 0.7 · EAS builds + Sentry (PR e)

**Files:**
- Create: `apps/mobile/eas.json`
- Modify: `apps/mobile/app.config.ts` (EAS `projectId`, `APP_VARIANT` handling, Sentry plugin)
- Create: `apps/mobile/src/lib/sentry.ts`
- Modify: `apps/mobile/app/_layout.tsx` (init Sentry), `apps/mobile/app/debug.tsx` (a "Send test error" button)
- Modify: `apps/mobile/metro.config.js` (Sentry metro config if required by the pinned SDK's docs)

**Interfaces:** Produces `initSentry(): void` (no-op when `EXPO_PUBLIC_SENTRY_DSN` is empty, so tests, CI and Codespaces run without Sentry).

### Steps

- [ ] **Step 1:** 🧑 **HUMAN: Expo account + EAS project.** The human runs `npx eas-cli login` and then `npx eas-cli init` in `apps/mobile` (this writes `extra.eas.projectId`; the agent then commits that id. It is not a secret).
- [ ] **Step 2: `eas.json`** (schema checked against EAS docs at the pinned eas-cli):

```json
{
  "cli": { "version": ">= <ADR 0002>", "appVersionSource": "remote" },
  "build": {
    "development": {
      "developmentClient": true, "distribution": "internal",
      "env": { "APP_VARIANT": "development" }
    },
    "development-simulator": {
      "extends": "development", "ios": { "simulator": true }
    },
    "preview": {
      "distribution": "internal", "channel": "preview",
      "env": { "APP_VARIANT": "preview" }
    }
  }
}
```

`development-simulator` is the **Apple-account fallback**: an iOS simulator build needs no paid Apple Developer account.

- [ ] **Step 3:** 🧑 **HUMAN: Sentry.** Create the Sentry org/project (React Native, Student Pack). The human puts the DSN in their `apps/mobile/.env.local` as `EXPO_PUBLIC_SENTRY_DSN` and stores `SENTRY_AUTH_TOKEN` as an EAS secret (`eas env:create`, run by the human) for source-map upload. The DSN is not highly sensitive, but it is still kept out of git and passed via env.
- [ ] **Step 4: Wire Sentry** following the `@sentry/react-native` Expo guide for the pinned version: `npx expo install @sentry/react-native`, add the config plugin with `organization`/`project` from env, and add `src/lib/sentry.ts`:

```ts
import * as Sentry from '@sentry/react-native';

export function initSentry(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({ dsn, environment: process.env.APP_VARIANT ?? 'development', sendDefaultPii: false });
}
```

Call it in `app/_layout.tsx` and wrap the root with `Sentry.wrap`. On `debug.tsx` add a "Send test error" button calling `Sentry.captureException(new Error('versus sentry test'))`.

- [ ] **Step 5: Builds (fallback-first order)**
  1. 🧑/agent: `eas build -p android --profile development` → the human installs the APK on a **physical Android phone** via the EAS install link/QR.
  2. agent: `eas build -p ios --profile development-simulator` → install on the iOS simulator (`eas build:run`). Needs an Expo login (🧑), but no Apple account.
  3. 🧑 **HUMAN, only once §14 #6 is resolved:** the Apple Developer account owner registers devices (`eas device:create`) and runs `eas build -p ios --profile development`. If it is still unresolved at PR time, the PR states "iOS physical device: blocked on Apple account, fallback met (Android device + iOS simulator)", and the open blocker stays in `CLAUDE.md`.
- [ ] **Step 6: Verify.** Tap "Send test error" on the Android device and on the iOS simulator. 🧑 The human confirms both events appear in Sentry and shares a screenshot.
- [ ] **Step 7: Closing routine.** Commit: `chore: add eas build profiles and sentry`. Tick 0.7 only when its accept criteria are met. If iOS hardware is blocked, tick it with a note, or leave it ◐. The team decides in review.

---

## Human checkpoints (summary)

| # | When | Who | What |
|---|---|---|---|
| H0 | Before anything | Teammate | Approve this plan (§0.2) |
| H1 | Step 0 | Catcher | Approve/perform installs of missing global tools |
| H2 | 0.1 Step 5 | Team | Confirm bundle id `com.versusminigames.app` |
| H3 | 0.4 Step 3 | Catcher | Create hosted `dev` Supabase project; manage keys out of band; link + deploy |
| H4 | 0.4 Step 5 | A fresh teammate | Codespace timing test (< 15 min) |
| H5 | 0.5 Step 4 | Catcher (repo admin) | Approve and apply branch protection on `main` |
| H6 | 0.7 Step 1 | Catcher | Expo account login + `eas init` |
| H7 | 0.7 Step 3 | Catcher | Sentry project, DSN, `SENTRY_AUTH_TOKEN` as EAS secret |
| H8 | 0.7 Step 5 | Apple account owner (TBD, §14 #6) | Device registration + iOS device build; until then use the fallback |
| H9 | 0.7 Steps 5–6 | Anyone with an Android phone | Install the dev build, trigger the Sentry test error |
| H10 | Every PR | Reviewer(s) | Review + merge (two reviewers if ledger/settlement/RLS; none in Phase 0) |

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Edge Runtime can't see `packages/` (0.3 Plan A) | Plan B esbuild bundle + stale-bundle CI guard; single bridge file keeps the switch to one line |
| `.ts` extension imports in game-core confuse Metro or tsc | `allowImportingTsExtensions` + `noEmit` in both tsconfigs. Verified by the 0.3 Step 6 simulator boot |
| pnpm hoisting + Metro monorepo resolution | `node-linker=hoisted` (§4); add `watchFolders` only if needed, per the pinned SDK's monorepo guide |
| Android emulator can't reach host Supabase | `10.0.2.2` + dev-only cleartext via expo-build-properties |
| Apple account unresolved | `development-simulator` profile + Android physical device (§14 #6 fallback) |
| Docker-in-Docker too slow for 15-min Codespace target | `hostRequirements` 4 CPU / 8 GB; `supabase db start` instead of the full stack for tests if needed |
| Library API drift | Every config above is re-checked against official docs for the ADR 0002 versions before it is written |
