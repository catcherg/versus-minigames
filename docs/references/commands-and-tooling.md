# Commands and Tooling

Canonical CLI reference, package manager rules, Docker setup, formatting, and native build guidelines.

## Daily Commands

```bash
pnpm install                                              # Node 26 LTS + pnpm 12 (packageManager pins it)
pnpm lint && pnpm typecheck && pnpm test                  # Run after every task
pnpm format                                               # Prettier write (CI runs pnpm format:check)
pnpm exec supabase start                                  # Full local Supabase stack (needs Docker/OrbStack)
pnpm exec supabase test db                                # pgTAP tests (run whenever SQL changes)
cd supabase/functions/api && deno task lint && deno task check && deno task test
pnpm dev:api                                              # Lean Supabase + serve api (no auth)
pnpm dev:api:auth                                         # Same + GoTrue, PostgREST, Realtime, Mailpit
pnpm test:api:up                                          # Stack for API integration tests (writes api/.env.test.local)
cd supabase/functions/api && deno task test:integration   # Needs pnpm test:api:up first
pnpm dev:api:stop                                         # Stop local Supabase stack
curl http://127.0.0.1:54321/functions/v1/api/health       # Expect {"status":"ok",...,"gameCore":"0.1.0"}
pnpm --filter @versus/mobile ios                          # Build and run dev build on iOS simulator
pnpm --filter @versus/mobile start                        # Metro for installed dev build
pnpm dlx expo-doctor                                      # Run in apps/mobile for dependency health
pnpm dlx eas-cli@27.4.1 <cmd>                             # Run in apps/mobile; EAS CLI is not a dependency
```

## Package Manager Rules (pnpm 12)

- The Supabase CLI is a pinned repo devDependency. Always run `pnpm exec supabase ...`, never a global install.
- pnpm settings (`nodeLinker: hoisted`, overrides) live in `pnpm-workspace.yaml`. pnpm 12 ignores them in `.npmrc`.
- pnpm 12 blocks packages published less than 24 h ago (`minimumReleaseAge`). Keep that policy on; if an install fails on it, pin the previous patch or wait.
- pnpm 12 blocks dependency install scripts by default. Allow or deny each one in `pnpm-workspace.yaml` under `allowBuilds` with a comment (`@sentry/cli` is denied because its optional platform package ships the binary).

## Formatting

- Always format TypeScript and Edge Function code with Prettier (`pnpm format`).
- Never run `deno fmt`: it rewrites every file to double quotes and breaks `pnpm format:check` in CI.

## Docker and OrbStack

- Docker runs through OrbStack (`~/.orbstack/bin/docker`). If `docker info` fails, run `orb start`.
- For pgTAP-only runs, `pnpm exec supabase db start` is lighter than a full `supabase start`.
- `pnpm test:api:up` fails to populate `API_URL` if only `supabase db start` is already running. Run `pnpm dev:api:stop` first.

## Native Builds and EAS

- After bumping native (Expo) packages, regenerate the git-ignored native folders inside `apps/mobile`:
  `CI=1 pnpm exec expo prebuild --clean --platform ios`
  A stale `Podfile.lock` causes `pod install` to fail.
- `pod install` fails with "Unicode Normalization not appropriate for ASCII-8BIT" if the shell lacks a UTF-8 locale. Run it with `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`.
- The EAS project is `@catcher-dev/versus-minigames`. Its ID is committed in `apps/mobile/app.config.ts` (`EAS_PROJECT_ID_COMMITTED`), enabling push registration. Dev builds made prior to that commit must be rebuilt.
- `EXPO_ACCESS_TOKEN` (optional API secret) is only required if enabling Expo enhanced push security.
- `INVITE_HOST` (app build) and `INVITE_BASE_URL` (API secret) enable https invite links; unset, links use `versus://`.

## Hosted Deployments

- `apps/mobile/.env.local` points at the hosted `dev` Supabase project. New games, routes, or migrations are invisible on `dev` until deployed.
- Follow `docs/dev-environments.md` for hosted deploy steps.
