# Versus Minigames

A friends-only mobile app where two players stake the same amount of virtual coins (no cash value) on a short head-to-head skill game. The server verifies every score. Built for the Fall 2026 Artificial Intelligence class (CIS 370).

- `ROADMAP.md` is the source of truth for scope, rules and task order.
- `CLAUDE.md` holds the current status and day-to-day commands.

## Repo layout

| Path | What |
|---|---|
| `apps/mobile` | Expo (SDK 58) app. Routes live in `src/app/` |
| `packages/game-core` | Pure, deterministic game rules shared by the app and the server |
| `supabase/` | Postgres config, migrations, pgTAP tests and the `api` Edge Function |
| `docs/` | Plans, ADRs, AI write-ups |

## Quickstart

There are two ways to work on the repo:

- **A Mac** does everything, including iOS and Android builds.
- **GitHub Codespaces** covers the backend, `game-core` and all the tests, but has no simulators.

Pinned versions live in [`docs/decisions/0002-versions.md`](docs/decisions/0002-versions.md). Environments, phones and secrets are covered in [`docs/dev-environments.md`](docs/dev-environments.md).

### Local macOS

**Prerequisites**

| Tool | Version | Notes |
|---|---|---|
| Node.js | 26 LTS (`.nvmrc`) | e.g. `nvm install` or Homebrew |
| pnpm | 12.16.1 (`packageManager`) | `npm install -g pnpm@12.16.1`. Corepack no longer ships with Node 25+. |
| Docker runtime | OrbStack or Docker Desktop, **running** | The local Supabase stack runs in containers |
| Deno | 2.9.8 | `brew install deno`, then `deno upgrade --version 2.9.8` |
| Xcode + iOS simulator | Xcode 26.6, iOS 26.5 simulator | Install from the App Store, then add a simulator runtime |
| CocoaPods | 1.17.0 | `brew install cocoapods` |
| Android Studio + emulator | current stable, with one AVD | Android only. Set `ANDROID_HOME` (usually `~/Library/Android/sdk`). |
| JDK | 17 | Android only. See the React Native environment-setup docs (e.g. Azul Zulu 17). |

The Supabase CLI does **not** need a global install. It is a pinned devDependency (3.0.0), so run it as `pnpm exec supabase …`.

**Install**

```bash
pnpm install
```

pnpm refuses packages published less than 24 hours ago (`minimumReleaseAge`). If an install fails on that, use the previous patch or wait. Don't turn the policy off.

**Run the tests**

```bash
pnpm lint && pnpm typecheck && pnpm test   # ESLint, tsc, Vitest (game-core)
pnpm format:check                           # Prettier, the same check CI runs
pnpm exec supabase start                    # local Supabase in Docker (the first run pulls images)
pnpm exec supabase test db                  # pgTAP tests in supabase/tests
(cd supabase/functions/api && deno task test)   # api Edge Function tests (Deno)
pnpm exec supabase stop                     # when you're done
```

`pnpm exec supabase status` prints the local URLs and keys. For pgTAP alone, `pnpm exec supabase db start` is faster than the full `start`.

**Run the app**

1. Start the local API (Docker/OrbStack running): `pnpm dev:api`. This starts a lean Supabase stack (Postgres, Kong, Edge Runtime) and serves the `api` function. Leave it running, and stop it later with `pnpm dev:api:stop`. Check it with `curl http://127.0.0.1:54321/functions/v1/api/health`. From Phase 1 on, use `pnpm dev:api:auth` instead: it adds sign-in (GoTrue), PostgREST and Mailpit (emailed codes at `http://127.0.0.1:54324`).
2. Create the app's env file: `cp apps/mobile/.env.example apps/mobile/.env.local`. It is git-ignored. Fill it in for the target you're running:

   | Variable | iOS simulator | Android emulator |
   |---|---|---|
   | `EXPO_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:54321` | `http://10.0.2.2:54321` |
   | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key (`sb_publishable_…`) from `pnpm exec supabase status` | same |
   | `EXPO_PUBLIC_API_URL` | `http://127.0.0.1:54321/functions/v1/api` | `http://10.0.2.2:54321/functions/v1/api` |
   | `EXPO_PUBLIC_SENTRY_DSN` | leave empty until task 0.7 | same |

   `10.0.2.2` is how the Android emulator reaches your Mac's `localhost`. Expo inlines `EXPO_PUBLIC_*` values when Metro bundles the app, so restart Metro after you change them. Never put the service-role key in this file (see [`docs/dev-environments.md`](docs/dev-environments.md)).

3. Build and run a development build:

   ```bash
   LANG=en_US.UTF-8 pnpm --filter @versus/mobile ios   # CocoaPods needs a UTF-8 locale; the first build is slow
   pnpm --filter @versus/mobile android                # needs Android Studio, an AVD and JDK 17
   pnpm --filter @versus/mobile start                  # Metro only, for a dev build that's already installed
   ```

To test on a **physical phone**, point the app at the hosted `dev` project instead. See [`docs/dev-environments.md`](docs/dev-environments.md).

### GitHub Codespaces

The repo ships a devcontainer (`.devcontainer/`). It has Node 26, pnpm 12.16.1, Deno 2.9.8 and Docker-in-Docker, and runs `pnpm install` for you.

1. On GitHub, open **Code → Codespaces → New with options**. Pick the branch and the **4-core** machine type.
2. Wait for the terminal to print `Ready.` from `.devcontainer/post-create.sh`.
3. Run the same commands as on a Mac: `pnpm lint && pnpm typecheck && pnpm test`, `pnpm exec supabase start`, `pnpm exec supabase test db`, and `deno task test` in `supabase/functions/api` (once it exists).

| Works in a Codespace | Doesn't work in a Codespace |
|---|---|
| `pnpm lint`, `typecheck`, `test` (`game-core`, Vitest) | iOS builds and the iOS simulator (they need macOS and Xcode) |
| `supabase start`, `supabase test db` (pgTAP), `functions serve` | Android builds (the container has no Android SDK) and the emulator (no KVM) |
| `deno test` for the `api` function | Running the app. Do app work on a Mac. |
| Supabase Studio on forwarded port 54323 | |

Codespaces on this private repo use the creator's own monthly allowance, and a 4-core machine uses it four times as fast as a 1-core one. Stop the Codespace when you're done.

### Scheduled sweep

Every minute `pg_cron` runs `public.invoke_sweep()`, which posts to `POST /api/internal/sweep`. That route does what time decides on its own (ROADMAP §8 timers): it expires challenges nobody answered in 24 h (the stake goes back), closes rounds whose deadline passed (the score stands), forfeits players who never started within their 24 h, and then settles or voids the matches that can now close.

**It is off wherever its secrets are missing**, which is the default for local, test and CI databases. Matches still settle inline when players act; only the time-based steps wait. It needs three values, set by a person, and the same secret in two places:

| Where | Name | Value |
|---|---|---|
| Function secret | `SWEEP_SECRET` | A long random string you generate (`openssl rand -hex 24`). Never commit it. |
| Vault (database) | `sweep_secret` | The same string. |
| Vault (database) | `api_url` | The function's URL as the database reaches it, without a trailing slash. |

Local (`pnpm dev:api:auth` running):

```bash
printf 'SWEEP_SECRET=%s\n' "$(openssl rand -hex 24)" > supabase/functions/.env   # git-ignored; restart dev:api:auth after
```

Then in SQL as `postgres` (Studio's SQL editor, or `docker exec -it supabase_db_versus-minigames psql -U postgres`):

```sql
select vault.create_secret('http://kong:8000/functions/v1/api', 'api_url');
select vault.create_secret('<the same value as SWEEP_SECRET>', 'sweep_secret');
```

`pnpm exec supabase db reset` removes both Vault secrets again.

Hosted (`dev`, `demo`): `pnpm exec supabase secrets set SWEEP_SECRET=<value>`, then run the two `vault.create_secret` calls in the project's SQL editor with `api_url` = `https://<project-ref>.supabase.co/functions/v1/api`. To change a value later, use `vault.update_secret`.

To see whether it ran:

```sql
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
select status_code, created from net._http_response order by created desc limit 5;   -- 200 = the route ran, 401 = the two secrets differ
```

### More

- [`docs/dev-environments.md`](docs/dev-environments.md): local vs. hosted `dev` vs. `demo`, how phones connect, the secrets rules, and the Codespace onboarding test.
- `CLAUDE.md` → **Commands**: the day-to-day command list.
