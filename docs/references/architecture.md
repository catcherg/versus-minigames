# Architecture and Key Numbers

Canonical architecture overview for Versus Minigames. For exact numeric constants in code, `packages/game-core/src/config.ts` is the source of truth.

## Product Summary

A friends-only iOS mobile app where two players stake equal amounts of **virtual coins** (no cash value) on a head-to-head skill game lasting two minutes or less. The server verifies every score and awards the winner the pot minus a 10% fee. V1 targets Darts, Trivia, and Word Race (Pool is a stretch goal), plus Elo ratings with a stake guardrail, the Darts Bot, and decision-theory/AI features.

- **Repo:** https://github.com/catcherg/versus-minigames (public, default branch `main`)
- **Workstreams (`ROADMAP.md` §11.2):** A Backend and economy, B App shell and social, C Games, D AI and content.

## Data Paths (§5)

- **Write path:** Every mutation goes through the `api` Edge Function (`supabase/functions/api/`). It verifies the JWT, loads state via the service-role client, runs `game-core`, and calls **one SQL function** that writes everything in a single transaction.
- **Read path:** The app reads its own rows via `supabase-js` under RLS. Match detail goes through `get_match_view()`, which redacts the opponent's score and state until the viewer finishes.
- **Live path:** The app subscribes to Postgres Changes on `matches` and a private Broadcast channel `live:<matchId>` written exclusively by `api`.
- **Shared rules:** `packages/game-core` runs authoritatively on the server (Deno) and for client previews and the practice bot (Metro), with no build step (ADR 0001).

## Repo Layout (§6)

| Path | Purpose |
|------|---------|
| `apps/mobile/` | Expo app: `src/app/` routes, `src/games/<game>/` renderers, `src/api/` typed client, `src/theme/`, `src/ui/` |
| `packages/game-core/` | Pure rules: `types.ts` (`GameModule`), `config.ts`, `rng.ts`, `economy.ts`, `elo.ts`, `guardrail.ts`, `settlement.ts`, `games/` |
| `supabase/` | `migrations/0001...0007`, `seed.sql`, `tests/database/` (pgTAP), `functions/api/` (Hono), `functions/_shared/` |
| `scripts/` | Word Race board builder, trivia generation/review, planned bot heatmaps and calibration |
| `content/` | `trivia/{pending,approved}`, `wordlists/` |
| `docs/` | `references/` (Layer 3), `decisions/` (ADRs), `plans/`, `ai/`, `evidence/`, `dev-environments.md` |
| `workflows/` | Repeatable ICM multi-stage pipelines (`new-game/`, `feature-phase/`) |
| `web/` | Invite landing page, `apple-app-site-association`, `assetlinks.json` |

## Key Numbers (Appendix A / §8)

- **Economy:** Starter grant 1,000 coins. Refill +500 when balance < 50, at most once per 24 h. Stakes 10 to 500 in steps of 5. Pot = `2 x stake`. Fee = `10%`. Expected value `EV = stake x (1.8p - 1)` (break-even `p ~ 55.6%`, about +39 Elo).
- **Elo:** Starts at 1200. `K = 40` for the first 15 rated games, then `20`. Rated: challenges and quick-match (`dev_tap` included per ADR 0004). Unrated: practice.
- **Guardrail:** Gap labels: Even (<100), Tough (100-299), Long shot (>=300). Gap >= 300 requires confirmation warning. Gap >= 500 caps stake at `min_stake`. Fewer than 5 rated games for either player caps stake at 100.
- **Timers:** 24 h to respond, 24 h to play. Every round starts 3 s after `/start` (ADR 0004). Round deadline = `start + limit + 5 s grace`. Live mode: both ready within 120 s, then 3 s countdown. Sweep runs every minute.
- **Games:**
  - `dev_tap`: 5 s tapping, dev builds only.
  - `darts`: 9 darts, max 540, 90 s.
  - `trivia`: 10 questions, <= 10 s each, max 1,500.
  - `word_race`: 4x4 grid, 90 s, boards with 50-80 words.
  - `pool`: 10 shots or 120 s (stretch goal).
- **Darts Bot:** 5 levels at Elo 800 / 1000 / 1200 / 1400 / 1600; stronger of two adjacent levels calibrated to win ~76%.

## ADR Index

| ADR | File | Decision |
|-----|------|----------|
| 0000 | `docs/decisions/0000-template.md` | ADR template |
| 0001 | `docs/decisions/0001-shared-code.md` | Shared `game-core` import strategy (Metro + Deno, no build step) |
| 0002 | `docs/decisions/0002-versions.md` | Pinned tool and library versions |
| 0003 | `docs/decisions/0003-api-auth-and-keys.md` | JWT verification in code (`getClaims`) and publishable/secret keys |
| 0004 | `docs/decisions/0004-match-engine-rules.md` | 3 s countdown, instant forfeit settle, rated `dev_tap`, `SWEEP_SECRET`, migration numbering |
| 0005 | `docs/decisions/0005-darts-and-word-race-rules.md` | Darts and Word Race rules, migrations 0006 (`darts_word_race`) and 0007 (`word_race_boards`) |
