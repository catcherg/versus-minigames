# 0005 · Darts and Word Race rules that the roadmap leaves open

- **Status:** Proposed (accepted when the PR that adds it is merged)
- **Date:** 2026-12-02
- **Deciders:** <teammates who approve the PR>
- **Roadmap sections affected:** §7 (migration numbers, where `word_race_boards` is created), §9.2 and §9.4 (details only), §11 tasks 5.1, 6.1 and 7.3 (wording only). The stack (§4), the schema shape (§7) and the economy and match rules (§8) do not change.

## Context

Darts and Word Race were built together on `feat/darts-word-race`, at Catcher's request, before a teammate approved the Phase 4 plan and with no Phase 6 plan. §9.2 and §9.4 are locked (§0.5) and were silent on the points below, so each answer is recorded here. The darts answers follow the Phase 4 plan's decisions D1–D9 (`docs/plans/phase-4-darts-and-bot.md`).

1. **What `releaseMs` measures.** §9.2 gives its range (0–10,000) but not where the clock starts.
2. **Numbers that must match on the phone and the server.** The sway uses frequencies and phases "from the seed". Two JavaScript engines can disagree in the last bits of a float.
3. **A dart exactly on a ring edge**, and what an unthrown dart counts for in the tiebreak.
4. **How a test shortens a round.** A module's `roundLimitMs` is a constant.
5. **What the phone may know about a Word Race board**, and what happens to a wrong word.
6. **Where boards come from before the annealer exists** (task 6.1, §10.4-B).
7. **Migration numbers.** §7 names `0006_content` (trivia and boards) and `0007_quickmatch`. Both games need a migration now, before either.

## Options considered

1. **`releaseMs`.** (a) Time since the round started: one clock, but a slow player would see a different sway from a fast one on the same dart. (b) The hold time of that dart, from touch-down to lift (chosen): every dart starts its sway at 0, so both players face the same curve.
2. **Sway numbers.** (a) Floats from the generator. (b) Integers (chosen): frequencies in milli-hertz, phases in milliradians, positions compared in tenths of a millimetre.
3. **Ring edge.** (a) The lower ring. (b) The higher-scoring ring (chosen): it is the darts convention ("the wire is in").
4. **Round length in tests.** (a) Wait 90 s. (b) Store the round length in the match config (chosen), as `dev_tap` already does.
5. **Wrong words.** (a) Refuse them in `validate` (HTTP 422, no state change). (b) Record them as an action whose outcome says `accepted: false` and why (chosen): §9.4 defines an outcome with a `reason`, and the action log then shows every attempt.
6. **Boards.** (a) Wait for the annealer. (b) Seeded generate-and-test now (chosen): both games ship, and the annealer later replaces the generator without touching the table or the module.
7. **Numbering.** (a) Put both games in `0006_content` with trivia: one file that two phases edit. (b) Number in build order (chosen), as ADR 0004 did.

## Decision

1. **Darts input.** One action per dart; `dart` must equal the number of darts already thrown. `releaseMs` is the hold time of that dart in whole milliseconds, 0–10,000. The app throws by itself at 10 s.
2. **Darts numbers.** `createSway(seed)` stores `f1MilliHz`, `f2MilliHz` (400–700) and a pair of phases in milliradians for each of the nine darts. The landing point is the aim plus the offset, rounded to 0.1 mm. `scoreAt` compares integer tenths of a millimetre.
3. **Darts edges and tiebreak.** A dart exactly on a ring edge scores the higher-scoring ring. The tiebreak is: more darts in a treble, a double or either bull; then the smaller summed distance from the bull, where a dart that was never thrown counts as 250 mm.
4. **Darts config.** `DartsConfig` carries `roundMs` (90,000 in real play). A player's public state holds their own throws without `releaseMs`.
5. **Word Race.** The phone gets the grid, the round length and `wordCount` (how many words the board holds), never the words. A word that is too short, not on the list or already found is recorded with `accepted: false`, a `reason` and 0 points. The server decides by the board's word list; `path` is stored for replay only (§9.4). The tiebreak is the longer longest word, then the earlier time of the last accepted word.
6. **Boards.** `scripts/build-word-boards.ts` builds 200 boards with the seed `word-race-boards-v1`: letters drawn by English frequency, at least 4 vowels, 50–80 ENABLE words, and no board that can spell a blocklisted word. The match seed picks the board (`boardIndex`), so both players get the same one. Task 6.1 (annealing, at least 500 boards, the comparison write-up) is still open and replaces this generator.
7. **Migrations.** `0006_darts_word_race.sql` enables both games and creates `word_race_boards` (no client access). `0007_word_race_boards.sql` is the generated board data, shipped as a migration so that hosted projects get it with `db push`. Trivia content becomes `0008_content.sql` (`trivia_questions` only) and quick-match `0009_quickmatch.sql`. This replaces the `0006_darts.sql` that the Phase 4 plan proposed.

## Consequences

- A game that needs database content at accept time gets it through `loadContent` in `supabase/functions/api/lib/game-content.ts`. The match routes stay the same for every game.
- A wrong Word Race word uses an action number and a row in `match_actions`. A round of fast wrong guesses is bounded by the 4 KB action limit and the 90 s clock only.
- Not built here, and still open in §11: the darts integrity flags (4.3), the Darts Bot and practice mode (4.4, 4.5), the annealer and its write-up (6.1), the missed-words list after a round and live mode (6.3). Task 4.2's accept line names an Android phone, which the team has not replaced (iOS only since 2026-11-10).
- The rules text (`rules-content.ts`) does not describe either game's tiebreak yet. Add it, and bump `RULES_VERSION` if the team decides that changes a rule's meaning.
