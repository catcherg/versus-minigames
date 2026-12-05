# iOS Simulator QA Reference

Canonical runbook and quirks for verifying UI and end-to-end flows on the iOS simulator. Save UI evidence screenshots in `docs/evidence/<phase-or-topic>/`.

## Simulator and Metro Setup

- **Target device:** The Versus dev build is installed on the **iPhone 17** simulator (not iPhone 17 Pro).
- **Port 8081 check:** A Metro process from an earlier session may already hold port 8081 and serve this checkout. Starting a second Metro lands on port 8082, which the installed dev build ignores.
- **Watch mode:** Always start Metro with plain `pnpm --filter @versus/mobile start`. Never pass `CI=1` during interactive checks; `CI=1` disables file watching and serves stale bundles.
- **Debug screen "server unreachable":** Start the local API with `pnpm dev:api` (with OrbStack/Docker running), then tap Check again.

## Pointing at Local Stack (Env Overrides)

- Shell `EXPO_PUBLIC_*` exports do NOT override `apps/mobile/.env.local` (which points at hosted `dev`).
- To point a simulator run at local Supabase without editing `.env.local`:
  1. Write the local values to git-ignored `apps/mobile/.env.development.local`.
  2. Restart Metro with `--clear`.
  3. Delete `apps/mobile/.env.development.local` when finished.

## Timing and Input Quirks

- **`dev_tap` 8-second window:** A `dev_tap` round ends 8 s after Start (3 s countdown + 5 s play), shorter than the gap between two agent tool turns. Put Start, a wait (`perl -e 'select(undef,undef,undef,3.6)'`), and the taps in **one** tool turn so calls execute sequentially.
- **Typing:** Simulator typing through automation drops characters when sent as a full string. Send one character per call.
- **Tapping:** Taps sent in parallel collide. Send taps one at a time.

## Two-User Flows, Deep Links, and Network Simulation

- **Second player via API:** To test two-person flows on one simulator, create the second user with `createTestUser` from `supabase/functions/api/integration/stack.ts` and drive their actions via `curl` against the served `api` function.
- **Direct screen deep links:**
  - Open match: `xcrun simctl openurl booted "versus://match/<id>"`
  - Open invite: `xcrun simctl openurl booted "versus://i/<code>"`
- **Appearance toggle:** Check every changed screen in both light and dark mode:
  - `xcrun simctl ui booted appearance dark`
  - `xcrun simctl ui booted appearance light`
- **Simulating lost connection:** Run `docker pause supabase_kong_versus-minigames` (requests time out after 10 s), verify offline UI and retry behavior, then run `docker unpause supabase_kong_versus-minigames`.
- **Stale session after `db reset`:** A simulator session created before `supabase db reset` fails to sign out ("Couldn't sign out"). Clear it with `xcrun simctl keychain booted reset` and relaunch the app.
