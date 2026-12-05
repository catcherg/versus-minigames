# AI trivia pipeline (ROADMAP task 5.1)

**Status:** scripts done; question bank in progress. The database table (migration 0004) and seeding approved questions into it come after the Phase 0 scaffold adds `supabase/`.

## What it is

Players get trivia questions that an LLM wrote and a human reviewer approved. No AI-generated question reaches a match without a named human reviewer.

```
generate-trivia.ts ──► content/trivia/pending/*.json ──► review-trivia.ts ──► approved/<category>.json ──► (seed into trivia_questions)
                                                                         └──► rejected/<category>.json  (kept so it's never re-suggested)
```

## Content shape

Each question mirrors the `trivia_questions` table in ROADMAP §7:

| Field | Notes |
|---|---|
| `id` | UUID, assigned by the generator |
| `category` | one of the six ids below |
| `difficulty` | 1 easy · 2 medium · 3 hard |
| `prompt` | ≤ 160 characters (players get 10 s per question on a phone) |
| `choices` | exactly 4 distinct strings, each ≤ 40 characters; no "all/none of the above" because the game shuffles choices per match |
| `answer_index` | 0–3 |
| `source` | `ai` |
| `generator` | model + prompt version, e.g. `claude-opus-5-5/trivia-v1` |
| `reviewed_by` | the reviewer who approved it |
| `explanation` | *pipeline only*: one or two sentences to help the reviewer fact-check; dropped at seeding |

### Categories

| id | Name |
|---|---|
| `science` | Science & Nature |
| `history` | History |
| `geography` | Geography |
| `sports` | Sports |
| `entertainment` | Film, TV, Music & Books |
| `food_drink` | Food & Drink |

### Difficulty balance

Every quiz uses the ramp `[1,1,1,2,2,2,2,3,3,3]` (3 easy, 4 medium, 3 hard), and the CSP in task 5.2 fills each slot from questions of that difficulty. So the bank aims for the same 30 / 40 / 30 split. The target is 300 approved questions (ROADMAP §13), which means 50 per category: **15 easy, 20 medium, 15 hard**. Each generator batch asks for that same split (a batch of 10 = 3 / 4 / 3). Plan to generate about 25% more than you need, since some get rejected.

## Generation (`scripts/generate-trivia.ts`)

- **Model:** `claude-opus-5-5` at `effort: high`, since factual accuracy matters more than speed or cost here.
- **Structured outputs:** the response is constrained to a JSON schema, then every question is checked again locally (`validateQuestion` in `scripts/lib/trivia.ts`).
- **Duplicates:** the prompt lists every question already in the bank for that category (pending, approved *and* rejected). The script also drops exact repeats (normalized text) and two questions in one batch with the same correct answer. That last check matters because the CSP won't put two same-answer questions in one quiz.
- **Refusal fallback:** the request opts into the API's server-side `fallbacks: "default"`. If a safety classifier declines, the API retries on its recommended fallback model, and the `generator` tag records whichever model actually answered.
- **Prompt versioning:** `PROMPT_VERSION` is stored in every question's `generator`. Bump it whenever the prompt changes, so the prompt log can compare how many questions each version got approved.
- **Prompt rules** (full text in the script): one indisputable answer; timeless only (no "current", "latest" or record holders that can change); plausible same-type distractors; nothing political, tragic or needing images.

## Review (`scripts/review-trivia.ts`)

The tool shows each pending question with the correct answer marked (✔), the explanation and any automatic warnings. The reviewer then picks one:

- **a**: approve as is
- **e**: edit any field, then approve (it re-validates before saving)
- **r**: reject with a reason
- **s**: skip (it stays pending)
- **q**: quit

Every decision is written to disk straight away, so quitting halfway loses nothing.

**Reject when:** the answer could change over time, sources disagree, two choices are defensible, the wording is a trick, it's too obscure for its difficulty (or too easy), or it's offensive. When in doubt, reject: there's plenty more where it came from.

`--stats` prints progress toward 15 / 20 / 15 per category.

## How to run

```bash
cd scripts
npm install                         # first time only
export ANTHROPIC_API_KEY=sk-ant-…   # your own key; never commit it
npx tsx generate-trivia.ts --category science --count 10
npx tsx generate-trivia.ts --category all --count 10      # one batch per category
npx tsx generate-trivia.ts --category history --dry-run   # see the exact prompt, no API call
npx tsx review-trivia.ts --reviewer <your name>
npx tsx review-trivia.ts --stats
npm test                            # unit tests for the shared checks
```

`scripts/package.json` is a temporary standalone package. Once the Phase 0 pnpm workspace lands, its dependencies move into the workspace and these become `pnpm` scripts.

## Results (fill in as the bank grows)

| Prompt version | Generated | Approved | Edited | Rejected | Top reject reasons |
|---|---|---|---|---|---|
| trivia-v1 | | | | | |
