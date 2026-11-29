# Phase 4 · Darts + Darts Bot: Implementation Plan

> **For agentic workers:** Execute this plan PR by PR (superpowers:executing-plans or superpowers:subagent-driven-development). Steps use checkbox (`- [ ]`) syntax. **Do not start any step until a teammate has approved this plan (ROADMAP §0.2), or Catcher says to start without that approval.** Steps marked 🧑 **HUMAN** must be done by a person. The agent stops, says exactly what is needed, and waits. The agent never creates accounts, signs in to a service, enters credentials, or changes repo or dashboard settings.

**Goal:** Two friends can stake coins on a "9-Dart Shootout": each drags a swaying reticle, releases nine darts, and the server computes every landing and the score. Anyone can also practise against the Darts Bot at five levels, fully on the phone, with no coins and no rating.

**Architecture:** `packages/game-core` gains the darts `GameModule` (board geometry, the seeded sway, validate / apply / tiebreak), the darts integrity rules, and the bot (error model, expected-score estimate, policy). One migration enables `darts` and adds the one function that writes `integrity_flags`. The match engine from Phase 3 is not changed apart from one hook at settlement: the routes already call `validate`, `apply`, `score` and `isFinished` on whatever the registry holds. The app adds a Skia renderer that plugs into `CLIENT_GAMES` and a practice screen that runs the same module locally. Two offline scripts build the bot's heatmaps and calibrate its levels.

**Tech stack:** `@shopify/react-native-skia` 2.14.0 · `react-native-reanimated` 4.7.1 with `react-native-worklets` 0.13.0 · `react-native-gesture-handler` 3.3.0 · Expo SDK 58 (expo-router 58.0.30) · Postgres 17 + pgTAP · Hono 4.13.16 on Deno 2.9.8 · Vitest 5.1.0 · Node 26 (runs the two scripts' TypeScript directly). Versions are from ADR 0002. All three rendering libraries are already in `apps/mobile/package.json`; this phase adds **no new runtime dependency** (one possible dev dependency, `@types/node`, see PR 4 Step 1).

**Spec:** `ROADMAP.md` §11 Phase 4 (tasks 4.1–4.5), with §3 (all constraints), §9.0, §9.2, §9.6, §10.2-C, §10.2-D (darts row), §10.4-E, §12 and Appendix A (`BOT_ESTIMATE`). `CLAUDE.md` is the quick reference. ADRs 0001–0004 apply. The Phase 3 plan (`docs/plans/phase-3-match-engine.md`) defines the engine this phase plugs into; its decision numbers are written "P3-D5" here.

## Global constraints (ROADMAP §3, applied to Phase 4)

- **No real money** (§3.1). Practice mode moves no coins at all.
- **Server-authoritative** (§3.2). A throw carries the aim point and the release time, nothing else. The server computes the landing, the segment and the points. An action with any extra key (a `points` field, say) is refused.
- **Skill only** (§3.3). The sway comes from the match seed, so both players get the same frequencies and the same phases for each dart.
- **`game-core` is pure** (§3.8, §3.14): no React, no Supabase, no `Math.random`, no `Date.now`, no `any`. The bot draws every random number from `createRng`.
- **Rounds ≤ 2 minutes** (§3.9): the darts round limit is 90 s.
- **Hidden information** (§3.10): darts has none. The sway parameters must reach the phone, because the phone draws the reticle. The seed itself stays in `match_secrets`. **The opponent's score is hidden in async mode** (§3.11) by the existing view.
- **Flags never auto-void** (§10.2-D). An integrity flag is a row for a human to read. It changes no status, no payout and no rating.
- **Tests first** (§0.3) for everything in `game-core`: the test is written and seen to fail before the code. This phase adds no SQL that moves coins.
- **Review** (§0.11): a PR and green CI. PR 2 adds a table index, a function and a grant next to RLS-protected tables, so ask a teammate to look at it; the request does not block the merge.
- **iOS only** (Catcher, 2026-11-10). No step builds, runs or measures anything on Android (see Q1).
- **`scripts/` is no longer off-limits.** The Phase 3 plan listed it as off-limits. Task 4.4 names two files there, so this phase creates exactly `scripts/build-bot-heatmaps.ts` and `scripts/calibrate-darts-bot.ts` (D15, Q6). Still off-limits: `content/`, `docs/spec/`, `.github/pull_request_template.md`, `docs/decisions/0000-template.md`, and every other file under `scripts/`.
- Work only on feature branches. Never push to `main`. No secrets in git. Format with Prettier, never `deno fmt`.

### Repo facts that matter here

- The engine is on `main` (PRs #28–#35). `routes/matches.ts` never names a game: it calls the registry entry's `validate`, `apply`, `score`, `isFinished`. `routes/challenges.ts` calls `entry.module.createConfig(seed, null)` at accept, which is what darts needs (its `Content` is `null`).
- `settleNow()` in `lib/match-engine.ts` is the one place every closing match passes through (inline settle, `GET`, the sweep). `settle_context()` already returns the config and both players' states.
- `service_role` has `SELECT` only on `integrity_flags` (P3-D2), and nothing writes that table yet.
- Migration 0003 seeded `darts` with `enabled = false`. Three tests rely on darts being off or unknown: `supabase/tests/database/030_match_schema.test.sql` (line 39), `040_challenge_flow.test.sql` (line 55), `supabase/functions/api/integration/challenges.test.ts` (line 130), and `packages/game-core/test/dev-tap.test.ts` (line 74) expects `getGame(GAMES, 'darts')` to be null. PR 2 changes all four.
- App: `GameRendererProps` gives a renderer `publicConfig`, `publicState`, `score`, `startsAtMs`, `endsAtMs`, `nowMs()`, `act()`. The action's `outcome` is **not** passed on (`use-match-round.ts` keeps only `publicState` and `score`). `act()` is ignored unless the phase is `playing`. `lib/action-queue.ts` sends one action at a time and stops on `finished: true`.
- No screen uses Skia, Reanimated or Gesture Handler yet, and nothing mounts `GestureHandlerRootView`.
- `.prettierignore` and `eslint.config.mjs` both skip `scripts/` ("owned by a teammate"). Arman's open PR #4 (`feat/trivia-pipeline`) adds `scripts/package.json`, `scripts/tsconfig.json`, `scripts/package-lock.json` and `scripts/lib/`. This phase must not create files with those names.
- `integration/match-helpers.ts`: `challenge()` and `ratingOf()` hard-code `'dev_tap'`.
- The dev Mac has 8 GB of RAM. Start only the stack a test needs. Heatmap and calibration runs must stay under about 1 GB and a few minutes (D13).

## Definition of done for Phase 4 (ROADMAP §11 accept criteria)

1. **4.1** Vitest proves, written first: bull and outer bull, the T20 and D20 edges, sector boundaries, off-board = 0, quantization to 0.1 mm, max 540, and the sway identical for identical seeds.
2. **4.2** On the iOS simulator: the board, the swaying reticle, drag to aim and release, the flight animation, the server's result after each throw, visit summaries. Screenshots and a short recording in `docs/evidence/phase-4/`. Frame rate: see Q1 (the ROADMAP line names an Android phone).
3. **4.3** `darts` is enabled and registered; both darts integrity rules write `integrity_flags` rows; a flagged match still settles normally.
4. **4.4** Vitest proves: bot actions always pass `validate`; level 5 beats level 1 in more than 95% of 1,000 simulated matches; each level's displayed value is within ±0.5 points of a 200,000-sample estimate. `docs/ai/darts-bot-calibration.md` holds the calibration results and the measured optimizer's-curse bias per level.
5. **4.5** `practice/darts` works: level picker (default nearest to the player's darts rating), a local round against the bot, results, the optional "Bot's brain" overlay. No request is sent during a practice round.
6. **Phase accept** (🧑 H5, needs two iPhones and the hosted `dev` project): a real staked darts match between two phones settles correctly; practice works with the phone in airplane mode. Until the hardware exists, the evidence is the same run on one simulator against a second user driven through the API, and practice with the API gateway paused. The Phase 4 status stays ◐ until H5.
7. CI (`js`, `functions`, `db`) is green on every PR.

## Decisions this plan makes (reviewers: check these first)

| # | Decision | Why |
|---|---|---|
| D1 | **Each throw is one action through the existing action queue: 9 actions per round.** `seq` runs 0–8 and the action also carries `dart` (0–8), which must equal the number of darts already thrown. | §9.2's action. `dev_tap` sent many small actions and dropped extras; darts sends few, and each one matters, so none may be dropped or reordered. The engine needs no change. |
| D2 | **One dart in the air at a time.** The app lets the player start aiming the next dart only after the server has answered the previous throw. | The queue could hold several throws, but a refused or lost throw would then shift every later `dart` index. With one in flight the phone never has to guess the server's state. The flight animation covers most of the wait. |
| D3 | **The 3 s countdown and "a forfeit ends the match at once" (ADR 0004) apply to darts unchanged.** The round's 90 s start when the countdown ends. | They are engine rules, not `dev_tap` rules. |
| D4 | **`releaseMs` is the time from touch-down to release for that dart, measured on the phone.** The sway clock for a dart starts at touch-down. A hold reaches 10,000 ms and then throws by itself. The server checks only the range, not the timing against its own clock. | §9.2 gives `releaseMs ∈ [0, 10_000]`, so it is per dart. Tying the sway to the server clock would make the landing depend on network delay, and the player would not get what they saw. A modified client can pick any value: that is the known V1 risk in §10.2-D, and the reason for the integrity rules (Q4). |
| D5 | **The config holds integers only:** `f1MilliHz`, `f2MilliHz` (400–700) and nine phase pairs in milliradians (0–6283). | The config is stored as `jsonb` and read back on every action. Integers survive that with no doubt about rounding. |
| D6 | **Geometry is computed on integer tenths of a millimetre.** The landing is rounded to 0.1 mm first; every ring test compares squared integers. | §9.2 says "quantized to 0.1 mm". A point can then never sit "almost" on a ring edge, and no integer point other than the centre lies exactly on a sector line. |
| D7 | **Ring edges belong to the higher-scoring ring:** `r ≤ 6.35` inner bull, `r ≤ 15.9` outer bull, `99 ≤ r ≤ 107` treble, `162 ≤ r ≤ 170` double, `r > 170` nothing. | §9.2 says "outside 170 = 0", so 170.0 is still a double. The other edges follow the same rule. |
| D8 | **`publicState` carries every throw so far** (`landing`, `segment`, `points`), and the renderer reads the last one. `GameRendererProps` does not change. | The renderer needs the server's result per throw, and a relaunched app needs the darts already on the board. Both come from the state `/start` and `/action` already return. |
| D9 | **Tiebreak details:** "marks" are darts in a treble, a double, the inner bull or the outer bull. A dart that was not thrown counts as 250.0 mm from the bull for the distance tiebreak. Distances are summed in whole tenths of a millimetre. | §9.2 leaves "bull" open (Q3). The furthest possible landing is about 219.8 mm, so an unthrown dart is always worse than a thrown one; otherwise a player with fewer darts would win the distance tiebreak. |
| D10 | **Integrity rules are a function on the registry entry** (`GameEntry.integrity`), evaluated in `settleNow()` for both players just before the match closes, and written by one new SQL function. Writing is best effort: a failure is logged and never stops a settlement. | One place covers the inline settle, the `GET` and the sweep. A unique index makes a repeat harmless. §10.2-D: flags never change an outcome. |
| D11 | **One migration, `0006_darts.sql`.** The content migration becomes `0007_content.sql` and quick-match `0008_quickmatch.sql`. | Migrations are numbered in build order (ADR 0004). ADR 0005 records the new numbers. |
| D12 | **Darts is rated** (`rated: true`), and `games.dev_only` stays false. | §10.2-A: challenges are rated. |
| D13 | **The bot's estimate lives in `game-core` as pure functions; the scripts only read arguments and write files.** A sample draws its sway from a pre-computed pool of sway patterns instead of searching for a low-sway moment each time. | The ROADMAP's tests for the estimate then run in Vitest with everything else, and a full five-level build is a few seconds and a few megabytes on the 8 GB Mac. |
| D14 | **Calibration tunes `σ_aim` only**, level by level outward from level 3, which keeps its starting guess (22 mm, 60 ms). `σ_t` keeps the §10.2-C starting guesses unless a level cannot reach its target. | Four win-rate targets cannot fix ten numbers. One number per level, searched by bisection, is reproducible and easy to explain in the write-up. |
| D15 | **The two scripts are plain Node 26 files** (`node scripts/<name>.ts`) with no `scripts/package.json` and no imports beyond `node:fs`, `node:path` and `game-core`. They are type-checked from `packages/game-core` (`tsconfig.scripts.json`). The ignore lists change from `scripts/` to the two named files being included. | PR #4 owns the `scripts/` package files. This keeps the two PRs from colliding whichever merges first (Q6). |
| D16 | **Heatmaps ship as generated `.ts` files behind a subpath export** (`@versus/game-core/ai`), not from `index.ts`. | The Edge Function imports `index.ts` only (ADR 0001), so the server bundle does not grow by five grids of about 29,000 numbers. `.ts` avoids JSON import differences between Metro and Deno. |
| D17 | **Practice reuses the match renderer.** A local hook supplies the same `GameRendererProps` by running the darts module on the phone. Nothing is stored and nothing is sent. | One renderer to build and test. "No coins, unrated" holds by construction: there is no request. |
| D18 | **ADR 0005** records D11's renumbering, and, if the team agrees, the iOS wording of the 4.2 accept line (Q1). | §0.5: locked sections change only through an ADR. |

## Local services each test needs

| Stack | Command (repo root) | Used by |
|---|---|---|
| none | — | `pnpm test` (Vitest), `deno task test` (unit), both scripts |
| db-only | `pnpm exec supabase db start` | `pnpm exec supabase test db` (pgTAP) |
| api-test | `pnpm test:api:up` | `deno task test:integration` |
| app-dev | `pnpm dev:api:auth` | The app on the iOS simulator (staked darts) |

Practice mode needs no stack once the app is signed in. After a migration changes: `pnpm exec supabase db reset`, then the tests.

## PR map and order

| Order | Branch | Tasks | Workstream | Depends on |
|---|---|---|---|---|
| 0 | `docs/phase-4-plan` | this plan | — | — |
| 1 | `feat/game-core-darts` | 4.1 | C · Games | PR 0 |
| 2 | `feat/api-darts` | 4.3 | A · Backend | PR 1 |
| 3 | `feat/app-darts` | 4.2 | C · Games / B · App shell | PR 1 to build; PR 2 to verify a staked match |
| 4 | `feat/darts-bot` | 4.4 | D · AI | PR 1 (parallel with PR 2 and PR 3) |
| 5 | `feat/app-darts-practice` | 4.5 | C · Games / D · AI | PR 3, PR 4 |

The PR numbers follow build order, not task order: the server wiring (4.3) comes before the renderer (4.2) because the renderer is verified against a real match.

**Suggested calendar** (W3, Nov 18–24; Phase 3's software finished early, so it can start sooner): PR 1 two days · PR 2 one day · PR 3 three days, with PR 4 in parallel over the same three · PR 5 two days.

### Every PR's closing routine

- [ ] `pnpm lint --ignore-pattern '.claude/**' && pnpm typecheck && pnpm test && pnpm format:check`. Add `pnpm exec supabase db reset && pnpm exec supabase test db` if SQL changed. Add `deno task lint && deno task check && deno task test` and `deno task test:integration` (api-test stack up) in `supabase/functions/api` if function code changed. Paste the output into the PR description.
- [ ] UI changes: iOS simulator screenshots under `docs/evidence/phase-4/`, linked in the PR.
- [ ] Tick the task box in `ROADMAP.md` §11 only when the accept criterion is met; set the Phase 4 status row to ◐.
- [ ] Append a `PROMPT_LOG.md` entry (Appendix B). Update `CLAUDE.md` → **Current status** and **Commands**.
- [ ] Conventional Commit(s), push the branch, open the PR with the Appendix C checklist in the body.
- [ ] 🧑 **HUMAN:** merge once CI is green.

---

## Shared interfaces (used by several PRs)

### `packages/game-core`: darts module (PR 1)

```ts
// config.ts: new block (not in Appendix A; see "Deliberate deviations")
export const DARTS = {
  DARTS_PER_ROUND: 9,
  DARTS_PER_VISIT: 3,
  ROUND_LIMIT_MS: 90_000,
  SWAY_AMPLITUDE_MM: 14,
  SWAY_MIN_MILLIHZ: 400,
  SWAY_MAX_MILLIHZ: 700,
  MAX_AIM_MM: 200,
  MAX_RELEASE_MS: 10_000,
  UNTHROWN_DISTANCE_TENTHS: 2_500, // D9
  FLAG_T20_DARTS: 7, // §10.2-D
  FLAG_MINIMUM_DARTS: 7,
  FLAG_MINIMUM_WINDOW_MS: 10,
} as const;

// games/darts/board.ts
export const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const;
export type Ring = 'inner_bull' | 'outer_bull' | 'treble' | 'double' | 'single' | 'miss';
export type Hit = { ring: Ring; sector: number | null; segment: string; points: number };
/** x, y in mm, origin at the bull, +y up. Rounds to 0.1 mm first (D6). */
export function scoreAt(x: number, y: number): Hit; // segment: 'T20' | 'D20' | 'S20' | 'BULL' | 'OUTER' | 'MISS'

// games/darts/sway.ts
export type Sway = { amplitudeMm: number; f1MilliHz: number; f2MilliHz: number; phasesMrad: [number, number][] };
export function createSway(seed: string): Sway; // f1, f2, then φ1ᵢ, φ2ᵢ for i = 0…8, in that draw order
export function swayOffset(sway: Sway, dart: number, tMs: number): { x: number; y: number };
/** Times (whole ms in [0, 10_000]) where |offset| has a local minimum. Used by the bot and the integrity rule. */
export function swayMinima(sway: Sway, dart: number): number[];

// games/darts/index.ts
export type DartsConfig = { sway: Sway };
export type DartsThrow = {
  dart: number;
  releaseMs: number;
  landing: { x: number; y: number }; // mm, one decimal
  ring: Ring;
  segment: string;
  points: number;
};
export type DartsState = { throws: DartsThrow[] };
export type DartsPublicState = { throws: Omit<DartsThrow, 'releaseMs'>[]; total: number };
export type DartsAction = { type: 'throw'; dart: number; aimX: number; aimY: number; releaseMs: number };
export type DartsOutcome = { landing: { x: number; y: number }; segment: string; points: number };
export function isDartsAction(value: unknown): value is DartsAction; // exactly these five keys
export function landingFor(sway: Sway, action: DartsAction): { x: number; y: number }; // aim + offset, rounded
export const darts: GameModule<null, DartsConfig, DartsConfig, DartsState, DartsPublicState, DartsAction, DartsOutcome>;

// games/darts/integrity.ts
export function dartsIntegrity(config: DartsConfig, state: DartsState): IntegrityFinding[];
// rules: 'darts_t20_count' { t20: n }, 'darts_release_at_sway_minimum' { darts: n, windowMs: 10 }

// types.ts: additions
export type IntegrityFinding = { rule: string; details: Record<string, number | string | boolean> };
export type GameEntry = {
  module: AnyGameModule;
  rated: boolean;
  /** Plausibility rules for one player's finished state (§10.2-D). Never changes an outcome. */
  integrity?(config: unknown, state: unknown): IntegrityFinding[];
};
```

Sway formula, with `t` in ms: `offsetᵢ(t) = (A·sin(2π·f1·t/1000 + φ1ᵢ), A·sin(2π·f2·t/1000 + φ2ᵢ))`, where `f = milliHz / 1000` and `φ = mrad / 1000`.

Sector lookup: `θ = atan2(y, x)` in degrees; `c = (90 − θ) mod 360` (clockwise from the top); `SECTORS[floor(((c + 9) mod 360) / 18)]`.

### `packages/game-core`: bot (PR 4), exported from `@versus/game-core/ai`

```ts
// ai/darts-bot.ts
export type BotLevel = { level: 1 | 2 | 3 | 4 | 5; elo: number; sigmaAimMm: number; sigmaTMs: number };
export type BotPolicy = { level: BotLevel; aim: { x: number; y: number }; expectedScore: number };
export const DARTS_BOT_LEVELS: readonly BotLevel[]; // from ai/darts-bot-levels.ts (written by the calibration script)
export function nearestBotLevel(rating: number): BotLevel;
/** The bot's next throw. Same action shape as a human's; it always passes darts.validate. */
export function botThrow(policy: BotPolicy, config: DartsConfig, dart: number, rng: Rng): DartsAction;
/** Plays nine darts through darts.validate and darts.apply. */
export function playBotRound(policy: BotPolicy, config: DartsConfig, rng: Rng): DartsState;

// ai/darts-estimate.ts
export type SwayPool = { sway: Sway; dart: number; lowSwayMs: number }[];
export function buildSwayPool(rng: Rng, size: number): SwayPool;
/** One simulated dart aimed at `aim`: the points it scores. */
export function sampleThrow(level: BotLevel, aim: { x: number; y: number }, pool: SwayPool, rng: Rng): number;
export function estimateCell(level: BotLevel, aim: { x: number; y: number }, samples: number, pool: SwayPool, rng: Rng): number;
export type Estimate = {
  level: BotLevel;
  gridMm: number;
  /** Stage 1: one value per grid cell inside |aim| ≤ 200, row-major, in tenths of a point; −1 outside. */
  coarse: { size: number; originMm: number; values: number[] };
  aim: { x: number; y: number };
  stage1AtAim: number;
  stage1Max: number;
  stage2AtAim: number;
  /** Stage 3: the independent final estimate. This is the number shown to players. */
  expectedScore: number;
};
export function twoStageEstimate(level: BotLevel, seed: string, opts?: Partial<typeof BOT_ESTIMATE>): Estimate;

// ai/heatmaps/level-1.ts … level-5.ts (generated) and ai/heatmaps/index.ts
export const HEATMAPS: Record<1 | 2 | 3 | 4 | 5, Estimate>;
```

The bot's error model (§10.2-C): `aim = target + N(0, σ_aim²)` on each axis, limited to `|aim| ≤ 200`; `releaseMs = lowSwayMs + N(0, σ_t²)`, rounded and limited to `[0, 10_000]`. `lowSwayMs` is the deepest entry of `swayMinima` between 400 and 4,000 ms. Normal draws use Box–Muller on `rng.next()`.

### SQL (PR 2)

| Function | Who may execute | Returns | Raises |
|---|---|---|---|
| `record_integrity_flags(p_match_id uuid, p_user_id uuid, p_flags jsonb)` | `service_role` | `int` rows added | `match_not_found` when the user is not a player of the match |

`p_flags` is `[{ "rule": "…", "details": { … } }, …]`. A unique index on `integrity_flags (match_id, user_id, rule)` and `on conflict do nothing` make a repeat a no-op.

### App modules (PR 3, PR 5)

```ts
// apps/mobile/src/games/darts/board-layout.ts (pure, Vitest)
export type BoardLayout = { centerX: number; centerY: number; ptPerMm: number };
export function boardLayout(width: number, height: number): BoardLayout; // fits a 200 mm radius plus a margin
export function toBoard(layout: BoardLayout, ptX: number, ptY: number): { x: number; y: number }; // flips y
export function toScreen(layout: BoardLayout, x: number, y: number): { x: number; y: number };
export function clampAim(x: number, y: number): { x: number; y: number }; // |aim| ≤ 200

// apps/mobile/src/games/darts/sway-worklet.ts (pure, 'worklet' directive, Vitest)
export function swayOffsetWorklet(sway: Sway, dart: number, tMs: number): { x: number; y: number };

// apps/mobile/src/games/darts/visits.ts (pure, Vitest)
export function visitSummaries(throws: DartsPublicState['throws']): { visit: number; segments: string[]; points: number }[];

// apps/mobile/src/games/darts/darts-game.tsx
export function DartsGame(props: GameRendererProps): JSX.Element; // registered as CLIENT_GAMES.darts

// apps/mobile/src/games/darts/practice-round.ts (pure, Vitest) (PR 5)
export type PracticeRound = { config: DartsConfig; you: DartsState; bot: DartsState; policy: BotPolicy };
export function newPracticeRound(seed: string, policy: BotPolicy): PracticeRound; // the bot's nine darts are decided here
export function practiceThrow(round: PracticeRound, action: unknown, elapsedMs: number): PracticeRound; // validate + apply
export function practiceResult(round: PracticeRound): { you: number; bot: number; outcome: 'won' | 'lost' | 'draw' };

// apps/mobile/src/hooks/use-practice-round.ts (PR 5): returns GameRendererProps for a local round
```

---

## PR 1 · The darts module in `game-core` (task 4.1)

**Files:**
- Create: `packages/game-core/src/games/darts/board.ts`, `sway.ts`, `index.ts`, `integrity.ts`
- Create: `packages/game-core/test/darts-board.test.ts`, `darts-sway.test.ts`, `darts.test.ts`, `darts-integrity.test.ts`
- Modify: `packages/game-core/src/config.ts` (`DARTS`), `test/config.test.ts`, `src/types.ts` (`IntegrityFinding`, `GameEntry.integrity`), `src/index.ts`
- Create: `docs/decisions/0005-darts-rules-and-numbering.md` (D18)
- Modify: `ROADMAP.md` (§7 migration comments, task text of 5.1 and 7.3, §9.2 tiebreak wording), `CLAUDE.md` (the lines ADR 0005 changes)

**Interfaces:** Produces "darts module" in "Shared interfaces". The registry entry is added in PR 2, so the server cannot run darts after this PR alone.

### Steps

- [ ] **Step 1: Branch.** `git fetch origin && git checkout -b feat/game-core-darts origin/main`.

- [ ] **Step 2: `DARTS` constants.** Extend `test/config.test.ts` with one `toEqual` for `DARTS`. Run `pnpm --filter @versus/game-core test`: fails. Add the block. Run: passes.

- [ ] **Step 3: Board, test first.** `test/darts-board.test.ts`. Every case is `scoreAt(x, y)` → `segment`, `points`:
  - **Bull:** `(0, 0)` → `BULL` 50; `(0, 6.3)` → `BULL` 50; `(0, 6.4)` → `OUTER` 25; `(0, 15.9)` → `OUTER` 25; `(0, 16)` → `S20` 20.
  - **T20 edges:** `(0, 98.9)` → `S20` 20; `(0, 99)` → `T20` 60; `(0, 107)` → `T20` 60; `(0, 107.1)` → `S20` 20.
  - **D20 edges:** `(0, 161.9)` → `S20` 20; `(0, 162)` → `D20` 40; `(0, 170)` → `D20` 40; `(0, 170.1)` → `MISS` 0.
  - **Sector order:** for `k` in 0…19, the point at radius 130 and angle `90° − 18k°` is `S<SECTORS[k]>`. Spot checks: `(130, 0)` → `S6`; `(0, −130)` → `S3`; `(−130, 0)` → `S11`.
  - **Sector boundaries:** at radius 130, angle 81.5° → `S20` and 80.5° → `S1`; angle 98.5° → `S20` and 99.5° → `S5`. The same four angles at radius 103 give `T20`, `T1`, `T20`, `T5`.
  - **Off-board:** `(0, 200)`, `(150, 150)`, `(−171, 0)` → `MISS` 0.
  - **Quantization:** `scoreAt(0, 98.96)` equals `scoreAt(0, 99)` (`T20`); `scoreAt(0, 98.94)` equals `scoreAt(0, 98.9)` (`S20`); `scoreAt(0.04, 0.04)` is `BULL`.
  - **Totals:** every result has `points` in `{0, 25, 50}` or `sector × {1, 2, 3}`; the highest possible is 60.

  Run: fails. Implement on integer tenths (D6): `xT = Math.round(x * 10)`, `r² = xT² + yT²`, compared with `63.5²`, `159²`, `990²`, `1070²`, `1620²`, `1700²`. Run: passes.

- [ ] **Step 4: Sway, test first.** `test/darts-sway.test.ts`:
  - `createSway('s')` deep-equals `createSway('s')`; `createSway('s')` differs from `createSway('t')`.
  - `f1MilliHz` and `f2MilliHz` are integers in 400–700; there are nine phase pairs, each an integer in 0–6283; `amplitudeMm` is 14.
  - `JSON.parse(JSON.stringify(sway))` deep-equals `sway` (the `jsonb` round trip).
  - A hand-checked point: with `f1MilliHz: 500`, phase 0, `swayOffset(…, 500).x` is 14 (to 9 decimals); at `t = 0` it is 0; at `t = 1000` it is 0.
  - `|offset.x| ≤ 14` and `|offset.y| ≤ 14` for 1,000 seeded samples of `(seed, dart, t)`.
  - Identical for identical seeds: for 20 seeds, `swayOffset` of two separately created sways agree for every dart at ten times.
  - Different darts of one seed have different phases (so the pattern cannot be memorised from the first dart).
  - `swayMinima`: every returned `t` has `|offset(t)|` no larger than at `t − 1` and `t + 1`; the list is sorted and not empty; pinned by an inline snapshot for one seed.
  - Pin the draw order with an inline snapshot of `createSway('versus')`: stored matches must replay.

- [ ] **Step 5: Module, test first.** `test/darts.test.ts`, with a helper `flat` (a config whose amplitude is 0, built by hand) and `aimFor(config, dart, target, releaseMs)` = `target − swayOffset(…)`:
  - **Shape:** `isDartsAction` accepts exactly `{ type: 'throw', dart, aimX, aimY, releaseMs }`; refuses a missing key, an extra key (`points: 60`), `null`, an array, a string number.
  - **`validate` refuses** (`invalid_action`): `dart` not equal to `state.throws.length` (a repeat, a skip); `aimX` or `aimY` not finite; `hypot(aim) > 200` (200 exactly is allowed); `releaseMs` negative, above 10,000 or not an integer. **`round_over`:** `elapsedMs < 0`, `elapsedMs ≥ 90_000`. A valid throw at `elapsedMs = 89_999` passes.
  - **`apply`:** with `flat`, aim `(0, 103)` → outcome `{ landing: { x: 0, y: 103 }, segment: 'T20', points: 60 }`; aim `(0.04, 103.04)` → landing `(0, 103)` (quantized). With a seeded config, the landing equals `aim + swayOffset(sway, dart, releaseMs)` rounded to 0.1 mm, and `landingFor` returns the same pair.
  - **`apply` does not change its input state.**
  - **Max 540:** nine throws built with `aimFor(…, (0, 103), 700)` on a seeded config score 540, and `isFinished` is true.
  - **Same seed, same result:** the same nine actions on two configs from one seed give deep-equal states.
  - **`isFinished`:** false with 8 darts at 60 s; true with 9 darts; true with 3 darts at 90,000 ms.
  - **`score`** is the sum of points; **`publicState`** has no `releaseMs` and has `total`.
  - **`publicConfig`** equals the config (the sway is public), and the state survives `JSON.parse(JSON.stringify(…))`.
  - **`tiebreak`** (equal scores): more marks wins (`T`, `D`, `BULL`, `OUTER` count; a single does not); equal marks → the smaller summed distance wins; a state with 8 darts loses the distance tiebreak to the same 8 darts plus a ninth anywhere; identical states → 0; the result is antisymmetric (`tiebreak(a, b) === −tiebreak(b, a)`).
  - `roundLimitMs` is 90,000, `rulesVersion` is 1, `id` is `'darts'`.

  Run: fails. Implement. `validate` must treat `action` as untrusted JSON (the comment at the top of `types.ts`). Run: passes.

- [ ] **Step 6: Integrity rules, test first.** `test/darts-integrity.test.ts`:
  - 7 darts in `T20` out of 9 → one finding `darts_t20_count` with `{ t20: 7 }`; 6 → none; 9 → `{ t20: 9 }`.
  - 7 darts whose `releaseMs` is within 10 ms of an entry of `swayMinima` → `darts_release_at_sway_minimum`; 6 → none; a release 11 ms away does not count.
  - Both at once → two findings. An empty state or a state with 5 darts → none.
  - A round of `playLikeAHuman` (a seeded helper: releases uniformly in 300–2,500 ms, aim error σ = 20 mm) raises nothing in 200 seeded rounds. This is the false-positive check; record the count in the PR.

- [ ] **Step 7: Exports.** Add everything in "Shared interfaces" to `src/index.ts`. Do **not** add darts to `GAMES` yet (PR 2).

- [ ] **Step 8: ADR 0005 and ROADMAP.** Write `docs/decisions/0005-darts-rules-and-numbering.md` in the ADR 0004 format: context (Phase 4 needs a migration before content; §9.2 leaves the bull and unthrown darts open in the tiebreak; `releaseMs` has no stated origin), options, decision (D4, D9, D11; and Q1's wording only if the team has answered), consequences. Edit ROADMAP only where the ADR says: the §7 comments (`0006_darts.sql`, `0007_content.sql`, `0008_quickmatch.sql`), "Migration 0006" → "0007" in task 5.1, "Migration 0007" → "0008" in task 7.3, and one sentence each in §9.2 for D4 and D9. `CLAUDE.md`: "migrations/0001…0007" → "0001…0008", and the ADR list.

- [ ] **Step 9: Closing routine.** Tick 4.1. PR title `feat: Phase 4 PR 1, the darts game module`.

---

## PR 2 · Server wiring: enable darts, registry, integrity flags (task 4.3)

**Files:**
- Create: `supabase/migrations/0006_darts.sql`, `supabase/tests/database/060_darts.test.sql`
- Modify: `supabase/tests/database/030_match_schema.test.sql` (darts is now enabled), `040_challenge_flow.test.sql` (use `trivia` for "game not available")
- Modify: `packages/game-core/src/games/registry.ts` (`darts: { module: darts, rated: true, integrity: dartsIntegrity }`), `test/dev-tap.test.ts` line 74 (use `'trivia'`)
- Modify: `supabase/functions/api/lib/match-engine.ts` (`flagIntegrity`, called from `settleNow`), `lib/match-engine.test.ts`
- Modify: `supabase/functions/api/integration/match-helpers.ts` (`gameId` parameters, `FAST_DARTS`, `throwDart`), `integration/challenges.test.ts` line 130 (use `'trivia'`)
- Create: `supabase/functions/api/integration/darts.test.ts`
- Modify: `routes/challenges.ts` (comment only: darts also has no content)

**Interfaces:** Consumes the darts module and `GameEntry.integrity`. Produces `record_integrity_flags`.

### Steps

- [ ] **Step 1: Branch** from `main` (PR 1 merged). `pnpm exec supabase db start`.

- [ ] **Step 2: pgTAP first.** `060_darts.test.sql`:
  - `games.enabled` is true for `darts`; `dev_only` is false; `supports_live` is false.
  - `record_integrity_flags` is executable by `service_role` only (not `anon`, not `authenticated`).
  - It adds one row per flag for a player of the match and returns the count; called again with the same flags it returns 0 and the table has no duplicates.
  - It raises `match_not_found` for a user who is not in the match, and for an unknown match.
  - An empty array and `null` add nothing and do not raise.
  - `integrity_flags` is still unreadable by `authenticated` and `anon`.
  - A match with flags settles with the same payout as one without (call `settle_match` after flagging; compare balances).

  Update `030` and `040` as listed. Run `pnpm exec supabase test db`: the new file fails.

- [ ] **Step 3: Migration `0006_darts.sql`.** `update public.games set enabled = true where id = 'darts';` · `create unique index integrity_flags_once on public.integrity_flags (match_id, user_id, rule);` · `record_integrity_flags` as `SECURITY DEFINER` with `search_path = ''`, revoked from everyone and granted to `service_role`, in the style of `0004`. `pnpm exec supabase db reset && pnpm exec supabase test db`: green.

- [ ] **Step 4: Registry.** Add the darts entry. Fix `dev-tap.test.ts`. Add a registry test: `getGame(GAMES, 'darts')?.rated` is true and its `integrity` returns an array for an empty state.

- [ ] **Step 5: `flagIntegrity`, unit test first** (`lib/match-engine.test.ts`, with the scripted fake client that file already uses):
  - a game with no `integrity` function makes no `record_integrity_flags` call;
  - a seat with a null state is skipped;
  - findings for one seat produce one call with that seat's user id and the findings;
  - no findings → no call;
  - a failing call is swallowed (logged with the match id only) and the settlement still happens;
  - it runs for `win`, `draw` and `void` decisions, and not for `wait`.

  Implement: in `settleNow`, after `decideSettlement` returns anything but `wait` and before the `refund_match` / `settle_match` call, run `entry.integrity?.(ctx.config, seat.state)` for both seats. No route reads or returns a flag.

- [ ] **Step 6: Integration tests first** (`integration/darts.test.ts`; api-test stack up; the real darts module with `roundLeadMs: 0`, and `FAST_DARTS` = darts with `roundLimitMs: 800` for the deadline cases). The helper `throwDart(p, user, matchId, seq, action)` posts one action.
  1. **Happy path.** a challenges b at 50, b accepts, both `/start`; the test reads the sway from `publicConfig`. a throws nine darts at `(0, 103)` (aim = target − offset); b throws nine at the centre with `releaseMs: 0`. Every response's `outcome.points` equals `scoreAt` of `landingFor(…)`; a's ninth response has `finished: true`; the match settles with a as the winner: +40, −50, house +10 for this match; both darts ratings exist; `matches.rules_version` is 1.
  2. **The round ends with the ninth action**, not by time: `me.status` is `finished` straight after it, with no `GET` in between. (`dev_tap` never finished by an action.)
  3. **Flags.** After test 1, `integrity_flags` has `darts_t20_count` for a, nothing for b, and the match is `settled`, not `void`.
  4. **Inputs only.** A throw with an extra `points: 180` key → 422 `invalid_action`, and the next valid throw still has `seq` unchanged. A body with a top-level `score` field is ignored.
  5. **Order.** `dart: 1` first → 422; a repeated `seq` → 409 `seq_conflict`; a tenth throw → 409 `not_playing`.
  6. **Range.** `aimX: 201` → 422; `releaseMs: 10_001` → 422; `releaseMs: 1.5` → 422.
  7. **Resume.** After three throws, `/start` again returns `nextSeq: 3`, three throws in `publicState`, the same `startedAt` and `deadlineAt`.
  8. **Time.** With `FAST_DARTS`: four throws, wait past the limit, `GET` → `finished`, score = those four darts; a throw after the limit → 409 `round_over`.
  9. **The sweep leaves a running round alone.** Mid-round, `sweep_due` with the real `now` then `POST /api/internal/sweep`: the player is still `playing` with the same state. With `p_now` after `deadline_at`: `finished`, score kept.
  10. **Forfeit mid-round** (ADR 0004): a has thrown two darts, b forfeits → settled at once, a wins.
  11. **Redaction.** While b has not played, b's view has `opponent.score: null` after a's nine darts.
  12. **Tiebreak.** Both score the same total, a with more trebles → a wins, `result.reason` is `tiebreak`. Identical throws → draw, both refunded.

  Change `challenge()` and `ratingOf()` in `match-helpers.ts` to take `gameId = 'dev_tap'`. Run: all green, and the existing suites unchanged.

- [ ] **Step 7: Smoke test through the served function.** `pnpm dev:api:auth`; with two `createTestUser` users and `curl`: challenge on `darts`, accept, start, nine throws each, `GET`. Paste the last response and `select public.ledger_invariant()` (0) into the PR.

- [ ] **Step 8: Closing routine.** 4.3 is ticked here. PR title `feat: Phase 4 PR 2, darts on the server and integrity flags`. Ask a teammate to look at the migration (H1).

---

## PR 3 · App: the Skia darts renderer (task 4.2)

**Files:**
- Create: `apps/mobile/src/games/darts/board-layout.ts` + test, `sway-worklet.ts` + test, `visits.ts` + test
- Create: `apps/mobile/src/games/darts/darts-game.tsx`, `board.tsx` (static board), `reticle.tsx`, `dart-flight.tsx`, `throw-strip.tsx` (the three darts of the current visit, the total, the time left)
- Modify: `apps/mobile/src/games/registry.ts` (`darts` entry: `name: 'Darts'`, `devOnly: false`, `howTo`), `apps/mobile/src/app/_layout.tsx` (`GestureHandlerRootView` at the root)
- Modify, only if a grep finds a hard-coded `dev_tap`: New Challenge, Results, `match-row.tsx`

**Interfaces:** Consumes `GameRendererProps`, `DartsConfig`, `DartsPublicState`, `landingFor`, `scoreAt`, `DARTS`. Produces `DartsGame`.

### Steps

- [ ] **Step 1: Branch, read the docs, prove the native side.** Branch from `main` (PR 1 merged; PR 2 for Step 8). Read these for the **pinned** versions and put the links in the PR (§0.8); do not write any of the calls below from memory:
  - **Skia 2.14** (<https://shopify.github.io/react-native-skia/>): `Canvas`, `Path`, `Circle`, `Group`, `Text` and how a font is loaded (`matchFont` or `useFont`); drawing a static scene once (`Picture` or a memoised tree); how a Reanimated shared value drives a Skia prop; the Reanimated and Gesture Handler versions it supports.
  - **Reanimated 4.7** (<https://docs.swmansion.com/react-native-reanimated/>): `useSharedValue`, `useDerivedValue`, `useFrameCallback`, `withTiming`; the 3 → 4 migration notes.
  - **Worklets 0.13** (<https://docs.swmansion.com/react-native-worklets/>): how a worklet calls back to the JS thread in this version (the name changed between releases), which functions are turned into worklets automatically, and whether a function imported from another package can be called from one.
  - **Gesture Handler 3.3** (<https://docs.swmansion.com/react-native-gesture-handler/docs/>): the pan gesture API in 3.x (it differs from 2.x), `minDistance(0)` or its 3.x equivalent so a touch that never moves still begins, the begin / update / end / finalize callbacks and which run on the UI thread, `GestureHandlerRootView`.
  - **Expo SDK 58** config for these three: whether `babel-preset-expo` already includes the worklets plugin (there is no `babel.config.js` in `apps/mobile`).

  Then draw one Skia circle that follows a pan on a throwaway screen in the installed dev build. If a native module is missing, rebuild (`pnpm --filter @versus/mobile ios`) and say so in the PR: teammates must rebuild too. Delete the throwaway screen.

- [ ] **Step 2: Pure helpers, tests first.**
  - `board-layout.test.ts`: `boardLayout(390, 600)` centres the board and fits radius 200 mm with the margin; `toBoard(toScreen(p))` returns `p` for ten points; screen "up" is board `+y`; `clampAim(300, 0)` is `(200, 0)`; `clampAim(0, 0)` is unchanged.
  - `sway-worklet.test.ts`: for 20 seeds, every dart and 50 times, `swayOffsetWorklet` equals `swayOffset` from `game-core` to 9 decimals. (The reticle runs on the UI thread and cannot call into `game-core`; this test keeps the two formulas the same.)
  - `visits.test.ts`: 0 throws → no summaries; 3 → one (`['T20', 'S5', 'S1']`, 66); 7 → two full visits and one partial.

- [ ] **Step 3: The board.** `board.tsx` draws, from `SECTORS` and the ring radii in mm through `boardLayout`: 20 sectors with alternating colours, the treble and double rings, both bulls, the wire lines, and the 20 numbers around the rim. It renders once and never re-renders during a round. Colours with enough contrast between a single and a double for colour-blind players; the numbers are real text so font scaling does not clip them.

- [ ] **Step 4: Aim and release.** One pan gesture over the canvas:
  - **Touch-down:** the reticle appears. Its centre is the aim point plus the sway; the aim point is the finger position moved up by a fixed amount (about 70 pt) so the finger does not cover it, then `clampAim`. The sway clock for this dart starts now (D4).
  - **Move:** the aim point follows the finger. The sway is added on the UI thread every frame with `swayOffsetWorklet`.
  - **Release:** `releaseMs` = whole milliseconds since touch-down, at most 10,000. The app calls `act({ type: 'throw', dart, aimX, aimY, releaseMs })` once. `aimX` / `aimY` are the aim point in mm, without the sway: the server adds the sway itself.
  - **10 s hold:** throws by itself with `releaseMs: 10_000`.
  - **Cancelled gesture** (a call, the app going to the background): no throw. The reticle disappears.
  - **One in the air (D2):** a new touch is ignored until the previous throw's answer is on screen. `dart` is always `publicState.throws.length`.
  - Nothing is thrown before `startsAtMs` or after `endsAtMs` (`act` already refuses outside `playing`; the gesture is also disabled so no reticle shows).

- [ ] **Step 5: Flight and result.** On release the dart flies (about 250 ms, `withTiming`) to `landingFor(sway, action)`: the phone's own preview. When the answer arrives, the dart is drawn at the **server's** landing from `publicState.throws`, with the segment and points beside it ("T20 · 60"). If the two differ by more than 0.1 mm, send a Sentry message with both pairs and no user data: it would mean the two engines disagree (see Risks). The `throw-strip` shows this visit's three slots, the running total (the server's `score`), darts left, and the time left from `endsAtMs − nowMs()`. After darts 3, 6 and 9 a visit summary ("Visit 1 · 66") shows for about a second without stopping the clock.

- [ ] **Step 6: Resume.** On mount, every throw in `publicState.throws` is drawn on the board at once, with no animation, and the next dart index follows from its length. This is what a relaunch in the middle of a round shows.

- [ ] **Step 7: Accessibility.** The canvas has an `accessibilityLabel` that states the round ("Dart 4 of 9, score 126, 61 seconds left") and the last result is announced. A drag-and-release game cannot be played with VoiceOver; say so in the PR and leave the full pass to task 9.3.

- [ ] **Step 8: Verify on the iOS simulator** (Metro without `CI=1`; `pnpm dev:api:auth`; a second user through `curl`, PR 2 merged). A 90 s round leaves time for several tool turns, but put the drag, hold and release of one dart in **one** turn (a touch path with a pause before lift-off).
  1. A full staked match at 50: nine darts thrown in the app; the second user throws nine through `curl`; Results shows the server's totals, the coin change and the rating change; `ledger_invariant()` is 0.
  2. Each landing on screen equals the `landing` in the action's response (compare three by hand with the request log).
  3. **Kill the app after two darts, relaunch, reopen the match:** two darts are on the board, the clock shows the right time left, the third dart can be thrown. This is the first time a resume **into a running round** can be seen (the 5 s `dev_tap` round was always over by then).
  4. Leave the match screen mid-round through **Leave**, come back from Home: same as 3.
  5. Send the app to the background for 20 s mid-round and return: the clock has moved 20 s, no dart was thrown.
  6. Pause the API gateway (`docker pause supabase_kong_versus-minigames`) mid-round, throw a dart: "Connection lost"; unpause, **Try again**: the round continues with the server's darts, and the lost dart is either on the board or not, never twice.
  7. Let the clock run out with five darts thrown: "Checking your score…", then Results with the five darts' total.
  8. Hold a dart for 10 s: it throws by itself.
  9. Frame rate: React Native's performance monitor while aiming, UI and JS thread, on the simulator. Record the numbers; they are an indication only (Q1, H5).

  Screenshots `4.2-ios-01-board.png`, `-02-aiming.png`, `-03-result.png`, `-04-visit-summary.png`, `-05-resume.png`, `-06-results.png`, and one screen recording of a visit.

- [ ] **Step 9: Closing routine.** Tick 4.2 **only if** Q1 has been answered so that the iOS evidence meets the accept line; otherwise leave it unticked and say why in the PR. PR title `feat: Phase 4 PR 3, the darts board and throwing`.

---

## PR 4 · The Darts Bot, heatmaps and calibration (task 4.4)

**Files:**
- Create: `packages/game-core/src/ai/darts-bot.ts`, `darts-estimate.ts`, `darts-bot-levels.ts` (generated), `index.ts`, `heatmaps/level-1.ts` … `level-5.ts` (generated), `heatmaps/index.ts`
- Create: `packages/game-core/test/darts-bot.test.ts`, `darts-estimate.test.ts`, `darts-heatmaps.test.ts`
- Create: `scripts/build-bot-heatmaps.ts`, `scripts/calibrate-darts-bot.ts`, `packages/game-core/tsconfig.scripts.json`
- Modify: `packages/game-core/package.json` (`exports["./ai"]`; `typecheck` also runs `tsconfig.scripts.json`), `src/config.ts` (`DARTS_BOT`: the five Elo values, the starting σ, the 400–4,000 ms low-sway window, the 0.76 target and its tolerance), `test/config.test.ts`
- Modify: `.prettierignore` and `eslint.config.mjs` (`scripts/` → `scripts/*` plus `!scripts/build-bot-heatmaps.ts` and `!scripts/calibrate-darts-bot.ts`; the generated heatmap files are added to `.prettierignore`)
- Create: `docs/ai/darts-bot-calibration.md`

**Interfaces:** Consumes the darts module. Produces "bot" in "Shared interfaces".

### Steps

- [ ] **Step 1: Branch and tooling.** Branch from `main` (PR 1 merged). Read the Node 26 docs on running TypeScript files directly (type stripping: which syntax is allowed, imports with a `.ts` extension across folders) and confirm `node scripts/x.ts` can import `../packages/game-core/src/index.ts`. Check whether `@types/node` is already installed; if the scripts' type-check needs it, add it as a root dev dependency pinned to the Node 26 line (pnpm's 24-hour rule applies) and note it in ADR 0002's table. Check that Metro resolves the new `./ai` subpath export (Expo SDK 58 Metro docs, package exports). If PR #4 has merged by now, fit the two files into its `scripts/` setup instead of D15 and say so in the PR.

- [ ] **Step 2: Bot throw, test first.** `test/darts-bot.test.ts`:
  - **Always valid:** for every level and 2,000 seeded `(seed, dart)` pairs, `darts.validate(config, state, botThrow(…), ctx)` is `{ ok: true }`. Include targets on the rim (`|target| = 200`) so the limit is exercised, and a level with `σ_t = 5,000` so the release limit is too.
  - **Seeded:** the same rng seed gives the same nine actions; a different one differs.
  - **`playBotRound`** returns nine throws and a score in 0–540, and uses `darts.apply` (a spy on the module counts nine calls).
  - **Error size:** over 5,000 throws at one target, the standard deviation of `aim − target` on each axis is within 5% of `σ_aim`.
  - **`nearestBotLevel`:** 700 → 1, 899 → 1, 901 → 2, 1200 → 3, 1300 → 3 (a tie goes to the lower level), 2000 → 5.

- [ ] **Step 3: Estimate, test first.** `test/darts-estimate.test.ts` (small sample counts so the file runs in a few seconds):
  - `buildSwayPool` is seeded; every entry's `lowSwayMs` is in 400–4,000 and is an entry of `swayMinima`.
  - `estimateCell` for a level with `σ_aim = 0.01`, `σ_t = 0` aimed at `(0, 103)` is above 55; aimed at `(0, 190)` (off the board) it is below 1.
  - **Stronger is better:** at the level's own best aim, level 5's estimate is above level 1's.
  - **The weak bot aims away from T20** (§10.2-C: this must emerge, not be coded): level 1's chosen aim is more than 30 mm from `(0, 103)`; level 5's is within 10 mm of it. If the starting σ values do not give this, record what they give and adjust the assertion to the calibrated values in Step 6, not the code.
  - `twoStageEstimate` is deterministic for a seed; `coarse.values` has one entry per grid cell and −1 outside the 200 mm circle; `aim` is one of the top `TOP_K` stage-1 cells; with the full `BOT_ESTIMATE` numbers the three stages use 200, 5,000 and 20,000 samples (assert on a sample counter).
  - **The curse is visible:** over 20 seeds with a deliberately small stage 1 (20 samples per cell), the mean of `stage1Max − expectedScore` is positive.

- [ ] **Step 4: Implement** `darts-bot.ts` and `darts-estimate.ts`. No file access, no clock: both are pure. Stage 3 uses an rng stream separate from stages 1 and 2 (`createRng(seed + ':report')`), which is what makes it independent (§10.4-E).

- [ ] **Step 5: `scripts/calibrate-darts-bot.ts`.** `node scripts/calibrate-darts-bot.ts [--seed n] [--matches 2000]`. Level 3 keeps (22 mm, 60 ms). For level 4, then 5, then 2, then 1: bisect `σ_aim` until the stronger of the pair wins 76% ± 2 points of 2,000 seeded matches against its already-fixed neighbour. Each candidate gets its own policy from `twoStageEstimate`. A match is two `playBotRound` calls on one seed, decided by `decideSettlement` (so the tiebreak applies); a draw counts as half a win. Output: `packages/game-core/src/ai/darts-bot-levels.ts` and a results table printed as Markdown (σ per level, the win rate of each adjacent pair with its 95% interval, level 5 against level 1, the mean score per level). If a level cannot reach the target by changing `σ_aim` alone (a strong level is limited by the 540 ceiling), the script says so and stops; then tune that level's `σ_t` as well and record it in the write-up.

- [ ] **Step 6: `scripts/build-bot-heatmaps.ts`.** `node scripts/build-bot-heatmaps.ts [--seed n]`: for each calibrated level, `twoStageEstimate` with the Appendix A numbers, written to `ai/heatmaps/level-<n>.ts`. It also prints, per level, `stage1AtAim`, `stage1Max`, `stage2AtAim`, the stage-3 value and a 200,000-sample check value. Run both scripts; commit the generated files. Running them again with the same seed must produce byte-identical files (check with `git diff`).

- [ ] **Step 7: Tests on the shipped files.** `test/darts-heatmaps.test.ts`:
  - for each level, `|HEATMAPS[n].expectedScore − estimateCell(level, aim, 200_000, …)| ≤ 0.5` (a fresh seed);
  - **level 5 beats level 1 in more than 95% of 1,000 simulated matches;**
  - each adjacent pair's stronger level wins between 70% and 82% of 1,000 matches (the calibration target with room for 1,000-match noise);
  - `expectedScore` rises with the level; `HEATMAPS[n].level` equals `DARTS_BOT_LEVELS[n − 1]`.

  If this file takes more than about 20 s in CI, move the 200,000-sample check behind its own `describe` with a longer timeout rather than lowering the sample count: the number is the accept criterion.

- [ ] **Step 8: Write-up** `docs/ai/darts-bot-calibration.md` (§0.12): the concept and lecture (utility-based agent and maximum expected utility, Monte Carlo estimation, the optimizer's curse; Lec 08, AIMA Ch 2 and 16); how it is applied (error model, grid, two stages plus an independent report, the sway pool); measured results (the calibration table from Step 5, each level's aim point and expected score, a small picture or table of where levels 1 and 5 aim, and per level the bias `stage1AtAim − expectedScore` and `stage1Max − expectedScore`); limits (D14, the 540 ceiling, the pool size); the exact commands and seeds to reproduce it.

- [ ] **Step 9: Closing routine.** Tick 4.4. PR title `feat: Phase 4 PR 4, the darts bot, heatmaps and calibration`.

---

## PR 5 · Practice mode (task 4.5)

**Files:**
- Create: `apps/mobile/src/games/darts/practice-round.ts` + test, `apps/mobile/src/hooks/use-practice-round.ts`
- Create: `apps/mobile/src/app/practice/darts.tsx`, `apps/mobile/src/games/darts/bot-brain-overlay.tsx`, `practice-results.tsx`
- Modify: `apps/mobile/src/app/_layout.tsx` (the route, inside the `hasProfile` guard), `(tabs)/index.tsx` (a "Practice darts" button), `darts-game.tsx` only if the overlay needs a slot

**Interfaces:** Consumes `DartsGame`, `darts`, `botThrow`, `playBotRound`, `HEATMAPS`, `nearestBotLevel` (from `@versus/game-core/ai`), `useRatings`. Produces the practice screen.

### Steps

- [ ] **Step 1: Branch** from `main` (PRs 3 and 4 merged).

- [ ] **Step 2: Pure round, test first.** `practice-round.test.ts`:
  - `newPracticeRound(seed, policy)` gives the bot nine valid throws on the same config the player gets (same sway, §3.3 holds in practice too), and is seeded;
  - `practiceThrow` applies a valid throw, returns the same round for an invalid one (a wrong `dart`, an extra key) and for one after 90,000 ms;
  - `practiceResult` after nine throws each: won / lost by score; equal scores go through `darts.tiebreak`; all equal → draw;
  - the module imports nothing from React Native, Expo, the API client or Supabase (an import-list test, as in `action-queue.test.ts`).

- [ ] **Step 3: `use-practice-round.ts`.** Returns `{ phase, props: GameRendererProps, round, restart }`: a local 3-2-1, then `startsAtMs` / `endsAtMs` from the phone's clock (`nowMs = Date.now`; no server offset), `act` = `practiceThrow`, `publicState` and `score` from `darts.publicState` / `darts.score`. The seed comes from the app, not from `game-core` (`Math.random` is fine here: it is the app, and nothing rides on it). It calls no API function.

- [ ] **Step 4: The screen** (`practice/darts.tsx`).
  - **Level picker:** five rows, "Level 3 · rating 1200" and each level's expected score per dart from `HEATMAPS`. The default is `nearestBotLevel(my darts rating)` from the cached `useRatings` value, or level 3 when there is none. This is a difficulty choice, not a stake: there is no stake anywhere on the screen.
  - A banner on every practice view: "Practice: no coins, no rating."
  - **The round:** `DartsGame` with the practice props. The bot's score for the visits the player has completed is shown beside the player's ("You 126 · Bot 98"), so the bot seems to play visit by visit.
  - **Results:** both totals, won / lost / draw, **Play again** (a new seed, same level), **Change level**, **Done**. No coin line, no rating line.
  - **"Bot's brain" (optional, cut first):** a switch that draws `HEATMAPS[level].coarse` as a colour layer over the board with the bot's aim point marked and its expected score. Shown between visits and on the results view only, so it never covers the player's own aiming.

- [ ] **Step 5: Verify on the iOS simulator.**
  1. A round against level 1 and one against level 5; the default level matches the rating.
  2. **With the API gateway paused** (`docker pause supabase_kong_versus-minigames`) for the whole round: practice plays to the end. The network log shows no request from the practice screens.
  3. Wallet balance, wallet history, `ratings`, `matches` and `match_actions` are unchanged after three practice rounds (queries before and after).
  4. The overlay: level 1's aim point is visibly away from T20, level 5's is on it.

  Screenshots `4.5-ios-01-levels.png`, `-02-round.png`, `-03-results.png`, `-04-bots-brain-l1.png`, `-05-bots-brain-l5.png`.

- [ ] **Step 6: Rules text.** Re-read `src/lib/rules-content.ts`: it must say practice has no coins and no rating if it mentions practice at all, and nothing in it may now be wrong for darts. Bump `RULES_VERSION` only if a rule's meaning changed. Expected: no bump.

- [ ] **Step 7: Closing routine.** Tick 4.5. The Phase 4 row stays ◐ until H5. PR title `feat: Phase 4 PR 5, darts practice against the bot`.

---

## Human checkpoints

| # | When | Who | What |
|---|---|---|---|
| H0 | Before anything | A teammate, or Catcher's go-ahead | Approve this plan (§0.2), including D1–D18 and the open questions. Q1 and Q6 need an answer from the team, not only a default |
| H1 | PR 2 | A teammate, if one is available | Look at migration 0006 (requested, not required: §0.11) |
| H2 | Every PR | Catcher | Merge once CI is green |
| H3 | When the hosted `dev` project exists | Catcher | `pnpm exec supabase db push` (0006) and `pnpm exec supabase functions deploy api` |
| H4 | After PR 1 | Catcher | Tell Zach, Jackson and Arman about ADR 0005: content is now migration 0007 and quick-match 0008. Tell Arman that two files appear under `scripts/` (Q6) |
| H5 | When two iPhones, the Apple account and hosted `dev` exist | Two teammates | The phase accept: a staked darts match on two phones settles correctly; practice with one phone in airplane mode; the frame rate while aiming on a physical iPhone. Then set Phase 4 to ☑ |
| H6 | After PR 3, only if Step 1 needed a rebuild | Everyone | Rebuild the dev build |

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| The phone and the server compute a different landing (`Math.sin` is not guaranteed to be bit-identical across Hermes, V8 and Node) | The server's landing is the one drawn and scored. Rounding to 0.1 mm makes a visible difference very unlikely. PR 3 Step 5 reports any difference to Sentry |
| The reticle formula in the worklet drifts from `game-core` | `sway-worklet.test.ts` compares the two on every run |
| A dart is lost or counted twice on a bad connection | One dart in the air (D2); the queue retries the same `seq` once; after any error the screen re-reads the round from `/start`. Verified in PR 3 Step 8.6. A dart whose request never arrived is lost: the server cannot know about it |
| The library APIs differ from what this plan assumes (three libraries, all on new major versions) | PR 3 Step 1 reads the pinned docs and proves a pan-driven Skia circle before any game code |
| A modified client sends perfect throws | Accepted for V1 (§10.2-D). Both darts rules flag it; a human can void the match (task 9.1's script) |
| The flag rules catch honest players | PR 1 Step 6's false-positive check; flags change nothing by themselves |
| A flag write fails and blocks a payout | Best effort, logged, never thrown (D10); unit-tested |
| Calibration cannot reach 76% for the top levels | The script says so and stops; tune `σ_t` for that level; the write-up records it (D14) |
| The heatmap tests are slow in CI | Pool-based sampling (D13); the 200,000-sample check has its own timeout |
| The server bundle grows by the heatmaps | Subpath export (D16); `index.ts` does not import `ai/` (a test asserts it) |
| `scripts/` collides with PR #4 | D15: no shared file names; PR 4 Step 1 re-checks |
| A round started seconds before `play_by` | Unchanged from Phase 3: the sweep only forfeits a player who is still `waiting`; a `playing` round runs to its own deadline. PR 2 test 9 covers the running round |
| Phase 4 is large for one week | PR 4 runs in parallel with PRs 2 and 3. Cut order inside the phase: the "Bot's brain" overlay, then visit summaries, then the bot-score-by-visit line in practice |

## Open questions for the team (defaults apply until someone says otherwise)

| # | Question | Default |
|---|---|---|
| Q1 | **Task 4.2's accept line is "holds ~60 fps on a mid-range Android phone", and the project is iOS only since 2026-11-10.** What replaces it? This needs a team decision or an ADR; this plan contains no Android work. | ADR 0005 proposes "~60 fps on a physical iPhone" (H5), with the simulator numbers as interim evidence. Until the team answers, 4.2 stays unticked |
| Q2 | Is one dart in the air at a time right (D2)? The alternative lets a fast player throw without waiting for the answer and resyncs on an error. | One at a time |
| Q3 | Tiebreak: does the outer bull count as a mark, and is 250 mm right for a dart that was not thrown (D9)? | Yes to both |
| Q4 | Should the server bound `releaseMs` by its own clock (D4)? It would stop an impossible hold time and nothing else, and a false refusal costs an honest player a dart. | No. Range check only |
| Q5 | **Does the 90 s round need anything the 5 s `dev_tap` round did not exercise?** Found so far: a resume into a running round (never seen before), a round that ends with the last action, the sweep running during a round, backgrounding. All four get a test or a simulator step (PR 2 tests 2, 7, 9; PR 3 Step 8.3–8.5). Is a mid-round kill allowed to cost only the time away, as now? | Yes: the clock keeps running, nothing else is lost |
| Q6 | `scripts/` was off-limits in Phase 3 and is marked teammate-owned in the lint and format config; PR #4 (Arman) adds its own package there. Is D15 acceptable, or should the two bot scripts live in Arman's package once #4 merges? | D15 now; move them if Arman prefers |
| Q7 | The §10.2-D "All games" row (repeated seq conflicts, actions faster than a minimum interval) is not darts-specific. Build it here or with task 9.1? | Task 9.1 |
| Q8 | Should practice show the bot throwing dart by dart with its own animation, instead of a score per visit? | Score per visit; animation only if PR 5 finishes early |
| Q9 | Should a practice result be saved anywhere (a local best score)? | No. Nothing is stored |

## Deliberate deviations from ROADMAP (for the reviewers; ADR 0005 records the starred ones)

- ★ **Migration numbers** (D11): `0006_darts.sql` is new; §7's `0006_content.sql` and `0007_quickmatch.sql` become `0007` and `0008`.
- ★ **`releaseMs` starts at touch-down** and a 10 s hold throws by itself (D4). §9.2 gives the range only.
- ★ **Tiebreak details** (D9): the outer bull is a mark; an unthrown dart counts as 250 mm.
- ★ **The 4.2 accept line** names Android (Q1). Proposed, not decided.
- **A `DARTS` and a `DARTS_BOT` block in `config.ts`**, which Appendix A does not list. They hold §9.2's and §10.2-C's numbers; none is new.
- **The config stores the sway as integers** (D5): frequencies to 0.001 Hz, phases to 0.001 rad.
- **`GameEntry` gains `integrity`** and `types.ts` gains `IntegrityFinding` (D10). §9.0's `GameModule` is unchanged.
- **A unique index on `integrity_flags`** and a function `record_integrity_flags` beyond §7's table. The table's shape is unchanged.
- **The bot's estimate is in `game-core`** (`ai/darts-estimate.ts`), and the scripts are thin (D13). §6 lists only `darts-bot.ts` and `heatmaps/` there.
- **Heatmaps are `.ts` files behind `@versus/game-core/ai`** (D16).
- **The scripts are not part of a `scripts/` package** (D15).
- **PR order differs from task order:** 4.3 is built before 4.2.
- **The "All games" integrity row waits for task 9.1** (Q7).
- **Android is not part of any step** (iOS only, 2026-11-10). The phase accept needs two iPhones.

## References (check them for the pinned versions before use, §0.8)

- React Native Skia: <https://shopify.github.io/react-native-skia/docs/getting-started/installation> and its "Animations" and "Gestures" pages
- Reanimated 4: <https://docs.swmansion.com/react-native-reanimated/>
- React Native Worklets: <https://docs.swmansion.com/react-native-worklets/>
- Gesture Handler 3: <https://docs.swmansion.com/react-native-gesture-handler/docs/>
- Expo SDK 58 library pages for the three: <https://docs.expo.dev/versions/v58.0.0/>
- Metro package exports: <https://metrobundler.dev/docs/package-exports>
- Node.js, running TypeScript natively: <https://nodejs.org/api/typescript.html>
- Supabase database functions and `SECURITY DEFINER`: <https://supabase.com/docs/guides/database/functions>
- pgTAP: <https://pgtap.org/documentation.html>
- Dartboard dimensions used in §9.2 (to cross-check the radii): <https://en.wikipedia.org/wiki/Darts#Dartboard>
