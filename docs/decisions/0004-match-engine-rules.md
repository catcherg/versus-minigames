# 0004 · Match engine rules that Phase 3 adds to the roadmap

- **Status:** Proposed (accepted when the PR that adds it is merged)
- **Date:** 2026-11-11
- **Deciders:** <teammates who approve the PR>
- **Roadmap sections affected:** §5 (sweep caller), §7 (migration numbers), §8 (settlement table, timers), §10.2-A (which games are rated), §11 tasks 3.6, 5.1 and 7.3 (wording only). The stack (§4), the schema shape (§7) and the economy numbers (§8) do not change.

## Context

The Phase 3 plan (`docs/plans/phase-3-match-engine.md`) builds the match engine. Writing it showed five places where §8 and §10 were silent, or disagreed with themselves. These are locked sections (§0.5), so each answer is recorded here. The numbers below (D1, D5, …) are the plan's decision numbers.

1. **No lead-in before a round.** §8 starts a player's clock at `/start`. The `dev_tap` round lasts 5 s, so the network delay of the `/start` response would come straight out of the round. Task 3.7 also asks for a countdown.
2. **What a forfeit does while the other player has not finished.** The §8 state diagram says "active → settled: both finished, or exactly one forfeited". The settlement table only had the row "one finished, other forfeited".
3. **Is `dev_tap` rated?** §10.2-A said `dev_tap` is unrated. The Phase 3 accept line says "ratings update" after a `dev_tap` match, and `dev_tap` is the only game until Phase 4.
4. **How `pg_cron` proves itself to `/internal/sweep`.** §5 and task 3.6 said "service key". `pg_net` writes request headers to a queue table that any database login can read.
5. **Migration numbers.** §7 names `0004_content` and `0005_quickmatch`, but Phase 3 needs more than one migration and is built before both.

## Options considered

1. **Lead-in.** (a) No lead-in: simplest, but every round loses the response delay. (b) A 3 s countdown before every round (chosen): one more refusal code, and the app can count down from the server's clock.
2. **Forfeit.** (a) Wait for the other player to play or time out: the match stays open for up to 24 h over a round that cannot change the result. (b) End the match at once (chosen): it is what the state diagram says.
3. **`dev_tap` rating.** (a) Unrated, with the rating path tested only through an injected registry: follows §10.2-A as written, but the phase accept line cannot be met on a phone. (b) Rated (chosen): whether a game is rated becomes a field of its registry entry.
4. **Sweep caller.** (a) The service key: no new secret, but a leaked header would give full database access. (b) A secret of its own (chosen): a leak can only trigger a sweep.
5. **Numbering.** (a) One `0003` of about 1,500 lines. (b) Three migrations in build order (chosen): three PRs that can each be reviewed.

## Decision

1. **D5 · Every round starts 3 s after `/start`.** `started_at = now + TIMERS.LIVE_COUNTDOWN_MS`. An action that arrives before `started_at` is refused (`round_not_started`). `deadline_at` is still `started_at` + the round limit + 5 s grace. The app shows 3-2-1 from the server clock.
2. **D6 · A forfeit ends the match at once.** If exactly one player has forfeited, the other player wins, whether or not they have played. If both have, the match is void and both stakes are refunded. `decideSettlement` in `game-core` implements this.
3. **D7 · `dev_tap` is rated.** `GameEntry.rated` in `packages/game-core/src/games/registry.ts` says whether a game changes ratings; `dev_tap` has `rated: true`. Ratings are per game, so a `dev_tap` rating affects no other game. Practice stays unrated. **This is the plan's default for its open question Q1.** If the team decides the other way, flip the flag and revert the §10.2-A line; nothing else depends on it.
4. **D11 · The sweep route has its own secret.** `SWEEP_SECRET` is a function secret, and a Vault secret for `pg_cron`. With no secret configured the route always answers 401 and the cron job does nothing. It lands in Phase 3 PR 5, which also updates ADR 0003's note about `/internal/sweep`.
5. **D1 · Migrations are numbered in build order.** Phase 3 adds `0003_matches_ratings.sql` (tables, RLS, read functions), `0004_match_functions.sql` (write functions) and `0005_sweep.sql` (sweep and schedule). The content migration becomes `0006_content.sql` and quick-match `0007_quickmatch.sql`.

## Consequences

- ROADMAP is edited in the same PR, and only for the points above: the §5 sweep row, the §7 migration comments, the §8 settlement row and a new "Round countdown" timer row, the §10.2-A rated line, and the task text of 3.6, 5.1 and 7.3. `CLAUDE.md` mirrors them.
- A round now takes 3 s longer from the player's tap on Start to the last action. The round limit itself (§3.9, two minutes or less of play time) is not affected.
- A player who forfeits by mistake loses at once; the app's forfeit button needs a confirmation (Phase 3 PR 7).
- Every developer who plays `dev_tap` gets a `dev_tap` rating row. Production builds hide the game (`games.dev_only`), so the row is never shown there.
- The in-app rules text already says "If one player forfeits or doesn't play in time, the other player wins", which matches D6. It does not mention the countdown. Re-read it when Phase 3 lands, and bump `RULES_VERSION` only if a rule changes meaning.
- The hosted projects need one more secret (`SWEEP_SECRET`) before the sweep runs there: a human step in PR 5.
- Anyone with a local branch that already has a `0004` or `0005` migration must renumber it.
