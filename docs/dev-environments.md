# Dev environments

How the backend environments fit together, how the app (and real phones) pick one, which values are secret, and how a new teammate proves the Codespace works. ROADMAP §4 (Environments) and task 0.4 are the source. Versions come from [ADR 0002](decisions/0002-versions.md).

> This file holds **placeholders only** (`<project-ref>`, `<anon-key>`, `<lan-ip>`). Real URLs and keys never go in git. Share them through the team password manager.

## The three environments

| Env | What it is | Data | Used for | Created |
|---|---|---|---|---|
| `local` | `pnpm exec supabase start`: the full Supabase stack in Docker on your Mac or in a Codespace | Throwaway. `pnpm exec supabase db reset` rebuilds it from `supabase/migrations/` + `seed.sql`. | Tests, CI, solo backend work, simulators and emulators | Already set up (`supabase/config.toml`) |
| `dev` | One hosted Supabase project shared by the team | Shared test data. Anyone can break it, so don't rely on it. | Team testing on real phones | Task 0.4, by a human (steps below) |
| `demo` | A second hosted Supabase project | Clean data plus seeded demo accounts | Demo week only | Task 9.6, by a human, using the same steps as `dev` |

### Local ports

| Port | Service |
|---|---|
| 54321 | Supabase API gateway: REST, Auth, Realtime, Storage, and Edge Functions under `/functions/v1/` |
| 54322 | Postgres (`postgres` / `postgres` locally; local-only credentials) |
| 54323 | Supabase Studio |
| 54324 | Local email inbox (Mailpit). Sign-in codes land here locally (Phase 1). |
| 8081 | Metro (the Expo dev server) |

The devcontainer forwards 54321, 54322, 54323 and 8081. VS Code / Codespaces forward 54324 automatically when it starts listening.

## How the app picks an environment

The app reads three values from `apps/mobile/.env.local` (git-ignored; `apps/mobile/.env.example` lists the names):

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_API_URL`

Expo inlines every `EXPO_PUBLIC_*` value into the JavaScript bundle when Metro builds it. So:

- **Restart Metro after changing the file** (`pnpm --filter @versus/mobile start --clear` if old values stick).
- **Anything named `EXPO_PUBLIC_*` is public.** Anyone with the app can read it. Only the URL and the anon (publishable) key may go there.

| Running on | Points at | `EXPO_PUBLIC_SUPABASE_URL` | `EXPO_PUBLIC_API_URL` |
|---|---|---|---|
| iOS simulator | `local` | `http://127.0.0.1:54321` | `http://127.0.0.1:54321/functions/v1/api` |
| Android emulator | `local` | `http://10.0.2.2:54321` | `http://10.0.2.2:54321/functions/v1/api` |
| Physical phone (recommended) | `dev` | `https://<project-ref>.supabase.co` | `https://<project-ref>.supabase.co/functions/v1/api` |
| Physical phone (advanced) | `local` | `http://<lan-ip>:54321` | `http://<lan-ip>:54321/functions/v1/api` |

The local anon key comes from `pnpm exec supabase status`. The `dev` anon key comes from the password manager. Cleartext `http://` only works in development builds: Android needs the dev-only cleartext setting from task 0.3, and release builds always use `https`.

## How phones connect to the hosted `dev` project

A real phone can't reach `127.0.0.1` on your Mac, so phones use the hosted `dev` project:

1. **Get a development build onto the phone.** Task 0.7 sets up EAS development builds (Android via EAS internal distribution; iOS needs the paid Apple account, see CLAUDE.md blockers). Until then, a phone plugged into the Mac by USB can take a local build: `pnpm --filter @versus/mobile android --device`, or `ios --device`, which needs code signing.
2. **Point your Mac's `apps/mobile/.env.local` at `dev`.** Use the "Physical phone (recommended)" row above, with the values from the password manager.
3. **Start Metro:** `pnpm --filter @versus/mobile start`. Open the dev build on the phone and pick your Mac's Metro server, or scan the QR code. The phone and Mac must be on the same Wi-Fi. If the network isolates devices (common on campus Wi-Fi), use `pnpm --filter @versus/mobile start --tunnel`.
4. **Supabase traffic goes over HTTPS** straight from the phone to `<project-ref>.supabase.co`. That works on any network, including cellular. Only the JavaScript bundle comes from Metro.

Two phones testing a match together both talk to the same `dev` project. They can share one Metro server or use two Macs.

## 🧑 HUMAN: create the hosted `dev` project (task 0.4, step 3)

An agent never does these steps. They need a Supabase account, a browser login and real secrets. The agent can prepare commands, but a person runs them.

1. **Create the project in the dashboard** (supabase.com → your **team organization** → *New project*):
   - Name: `versus-dev`.
   - Database password: generate a strong one and save it straight into the team password manager.
   - Region: the one closest to the team.
   - Plan: Free. Free projects pause after a stretch of inactivity (about a week at the time of writing). Restore a paused project from the dashboard.
   - Invite the other teammates to the organization, so everyone can read logs.
2. **Copy the client values** from the project's API settings (*Project Settings → API / API Keys*):
   - The project URL, `https://<project-ref>.supabase.co`.
   - The **anon** key, which newer projects call the **publishable** key (`sb_publishable_…`).
   - Do **not** copy the `service_role` / secret key (`sb_secret_…`). Nothing in our setup needs it outside Supabase.
3. **Put them in your own `apps/mobile/.env.local`:**

   ```bash
   EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
   EXPO_PUBLIC_API_URL=https://<project-ref>.supabase.co/functions/v1/api
   ```

   Share the three values with the team **out of band** (password manager), never in git, issues, PRs or chat logs.
4. **Link the repo and deploy the API.** From the repo root:

   ```bash
   pnpm exec supabase login                              # browser login; stores *your* access token locally
   pnpm exec supabase link --project-ref <project-ref>   # asks for the database password
   pnpm exec supabase functions deploy api               # deploys supabase/functions/api (task 0.3)
   ```

   `link` writes to `supabase/.temp/`, which is git-ignored. From Phase 1 on, schema changes reach `dev` with `pnpm exec supabase db push` after their PR merges. Run it from `main`, never from a feature branch.
5. **Verify** that the hosted API serves the same `game-core` version as local (task 0.4, step 4):

   ```bash
   curl https://<project-ref>.supabase.co/functions/v1/api/health
   ```

   A 401 means the function still sits behind the gateway's JWT check. ADR 0001 (task 0.3) records how `api` is configured.

## Secrets: what goes where

**The service-role key never goes in the app or in git.** That covers `.env.local`, any `EXPO_PUBLIC_*` variable, `app.config.ts`, EAS env vars for the app, and any committed file. It bypasses row-level security, so anyone holding it can move coins and read every match secret (ROADMAP §0.10, §3.6). Edge Functions don't need a copy: Supabase injects it into every function as the built-in `SUPABASE_SERVICE_ROLE_KEY` secret.

| Value | Sensitivity | Where it lives | Never in |
|---|---|---|---|
| Project URL / `<project-ref>` | Low | `.env.local`, password manager | git (keep env-specific values out anyway) |
| Anon / publishable key | Low: it ships inside the app, and RLS protects the data | `.env.local`, password manager | git |
| Service-role / secret key | **High**: full database access, bypasses RLS | Supabase dashboard only; auto-injected into Edge Functions | the app, `.env.local`, git, chat |
| Database password | High | Password manager | git, chat |
| Supabase access token (`supabase login`) | High, and personal | The CLI's local credential store, one per person | git; never shared |
| Other function secrets (e.g. a server-side Sentry DSN) | Varies | `pnpm exec supabase secrets set NAME=value` | git |

If a high-sensitivity value ever lands in git, a PR, an issue or a chat log, rotate it in the dashboard right away and tell the team. Deleting the commit isn't enough.

## Codespaces devcontainer

`.devcontainer/devcontainer.json` and `.devcontainer/post-create.sh`. Choices were checked on 2026-11-07:

| Piece | Choice | Why |
|---|---|---|
| Base image | `mcr.microsoft.com/devcontainers/typescript-node:5-26-trixie` | Image major 5, Node 26 LTS (ADR 0002), Debian 13. The MCR tag list publishes `26`, `5-26`, `5-26-trixie`, `5-26-bookworm` and patch tags up to `5.2.5-26-trixie`. The floating `5-26-trixie` picks up image security patches without changing the Node major. |
| Docker | `ghcr.io/devcontainers/features/docker-in-docker:4` (v4.1.3), `"moby": false` | `supabase start` needs a Docker daemon. Debian trixie has no Moby packages, and the feature refuses `moby: true` there, so it installs Docker CE. |
| Deno | `ghcr.io/devcontainers-extra/features/deno:1` (v1.0.4), `"version": "2.9.8"` | Downloads the exact `v2.9.8` release binary from GitHub. We didn't use `ghcr.io/devcontainers-community/features/deno:1`, because it turns on `deno.enable` and makes Deno the default formatter for the **whole** workspace, which fights ESLint and Prettier in the Node packages. |
| Supabase CLI | No feature | It is a pinned repo devDependency (3.0.0). The lockfile carries the `@supabase/cli-linux-*` binaries, so `pnpm exec supabase` works in the container. |
| pnpm | `npm install -g pnpm@12.16.1` in `post-create.sh` | Corepack no longer ships with Node 25+. The image's npm global prefix belongs to the `node` user, so no sudo is needed. |
| Machine | `hostRequirements`: 4 CPUs, 8 GB | The full local Supabase stack plus `pnpm install` and the VS Code server need it. |
| VS Code | ESLint, Prettier, Deno (only for `supabase/functions` via `deno.enablePaths`), Expo Tools | Prettier is the default formatter, and the workspace TypeScript (6.0.3) is used. |

When ADR 0002 changes the Node, pnpm or Deno version, update `devcontainer.json` and `post-create.sh` in the same PR. CI (task 0.5) has to match too.

## Codespace onboarding test (task 0.4 acceptance)

**Goal (ROADMAP task 0.4):** a teammate who has never touched the repo gets `supabase start` and the tests green in a fresh Codespace in **under 15 minutes**.

1. **Start a timer** when you click *Create codespace*: GitHub → repo → **Code → Codespaces → ⋯ → New with options**. Pick the PR branch (or `main` after merge) and the **4-core** machine type.
2. Wait until the terminal prints `Ready.` (the end of `post-create.sh`). Note the time.
3. Run:

   ```bash
   pnpm lint && pnpm typecheck && pnpm test
   pnpm exec supabase start
   pnpm exec supabase test db
   ```

4. **Stop the timer** when `supabase test db` passes.
5. Record the result in the PR description and in the table below: who, date, machine type, time to `Ready.`, total time, and anything that broke or confused you.
6. Stop or delete the Codespace (*Code → Codespaces → ⋯*) so it stops using your allowance.

| Date | Teammate | Machine | Create → `Ready.` | Total to green | Notes |
|---|---|---|---|---|---|
| _not run yet_ | | | | | |

**If it takes longer than 15 minutes**, these are the levers, cheapest first:

1. pgTAP only needs Postgres: `pnpm exec supabase db start` instead of the full `start`.
2. Skip the services the tests don't touch: `pnpm exec supabase start -x studio,imgproxy,logflare,vector,mailpit,supavisor`.
3. Codespaces prebuilds for `main` (a repo admin enables them; prebuild storage is billed to the repo owner). They cache the image and the features. To also cache `pnpm install`, move it from `postCreateCommand` into `updateContentCommand`.
