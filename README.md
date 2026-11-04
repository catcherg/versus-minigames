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

## Quickstart (macOS)

Prerequisites: Node 26 LTS, pnpm 12, Docker (OrbStack or Docker Desktop), Deno 2, Xcode with an iOS simulator, CocoaPods. For Android you also need Android Studio with an emulator and JDK 17.

```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test
pnpm exec supabase start && pnpm exec supabase test db
pnpm --filter @versus/mobile ios
```

A fuller quickstart (Codespaces, the hosted dev project, phones) comes with task 0.4.
