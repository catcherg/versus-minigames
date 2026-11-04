// Shared types, constants and file helpers for the trivia content pipeline (ROADMAP task 5.1).
// Used by generate-trivia.ts and review-trivia.ts. Pure Node: no Supabase, no app code.

import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The six V1 categories. Ids are snake_case because they go into `trivia_questions.category`. */
export const CATEGORIES = {
  science: 'Science & Nature',
  history: 'History',
  geography: 'Geography',
  sports: 'Sports',
  entertainment: 'Film, TV, Music & Books',
  food_drink: 'Food & Drink',
} as const;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as Category[];

export type Difficulty = 1 | 2 | 3;
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { 1: 'easy', 2: 'medium', 3: 'hard' };

/** Every quiz is 3 easy, 4 medium, 3 hard (TRIVIA_CSP.DIFFICULTY_RAMP), so the bank aims for 30/40/30. */
export const DIFFICULTY_SHARE: Record<Difficulty, number> = { 1: 0.3, 2: 0.4, 3: 0.3 };

/** Target bank: 300 approved across 6 categories (ROADMAP §13) → 50 per category → 15 / 20 / 15. */
export const TARGET_PER_CATEGORY = 50;

/** Mobile UI limits: the player has 10 s per question, so the prompt has to be readable in ~3 s. */
export const MAX_PROMPT_CHARS = 160;
export const MAX_CHOICE_CHARS = 40;

/**
 * One question as stored in content/trivia/**.json. Mirrors the `trivia_questions` table (§7),
 * plus `explanation`, which helps the human reviewer and is dropped when seeding the database.
 */
export interface TriviaQuestion {
  id: string;
  category: Category;
  difficulty: Difficulty;
  prompt: string;
  choices: [string, string, string, string];
  answer_index: 0 | 1 | 2 | 3;
  explanation: string;
  source: 'ai' | 'human';
  /** Model + prompt version, e.g. "claude-opus-5-5/trivia-v1". */
  generator: string | null;
  /** Teammate who approved it. Null while pending. */
  reviewed_by: string | null;
  /** Set when a reviewer rejects it. */
  reject_reason?: string;
}

// ---------- validation ----------

export type Problems = string[];

/** Returns a list of problems; an empty list means the question is well-formed. */
export function validateQuestion(q: unknown): Problems {
  const p: Problems = [];
  if (typeof q !== 'object' || q === null) return ['not an object'];
  const o = q as Record<string, unknown>;

  if (typeof o.category !== 'string' || !(CATEGORY_IDS as string[]).includes(o.category)) {
    p.push(`category must be one of ${CATEGORY_IDS.join(', ')}`);
  }
  if (o.difficulty !== 1 && o.difficulty !== 2 && o.difficulty !== 3) p.push('difficulty must be 1, 2 or 3');

  if (typeof o.prompt !== 'string' || o.prompt.trim().length < 10) p.push('prompt is missing or too short');
  else if (o.prompt.length > MAX_PROMPT_CHARS) p.push(`prompt is over ${MAX_PROMPT_CHARS} characters`);

  if (!Array.isArray(o.choices) || o.choices.length !== 4) {
    p.push('choices must be exactly 4 strings');
  } else {
    const choices = o.choices as unknown[];
    if (choices.some((c) => typeof c !== 'string' || c.trim() === '')) p.push('every choice must be a non-empty string');
    else {
      const strs = choices as string[];
      if (strs.some((c) => c.length > MAX_CHOICE_CHARS)) p.push(`a choice is over ${MAX_CHOICE_CHARS} characters`);
      if (new Set(strs.map(normalize)).size !== 4) p.push('choices must all be different');
      if (strs.some((c) => /\b(all|none|both) of the above\b/i.test(c))) {
        p.push('no "all/none of the above": choices are shuffled per match');
      }
    }
  }
  if (!Number.isInteger(o.answer_index) || (o.answer_index as number) < 0 || (o.answer_index as number) > 3) {
    p.push('answer_index must be 0–3');
  }
  if (typeof o.explanation !== 'string' || o.explanation.trim() === '') p.push('explanation is missing');
  return p;
}

/** Lowercase, strip punctuation and extra spaces. Used for duplicate detection. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function correctAnswer(q: Pick<TriviaQuestion, 'choices' | 'answer_index'>): string {
  return q.choices[q.answer_index];
}

// ---------- files ----------

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '..', '..');
export const TRIVIA_DIR = path.join(REPO_ROOT, 'content', 'trivia');
export type Bucket = 'pending' | 'approved' | 'rejected';
export const bucketDir = (b: Bucket) => path.join(TRIVIA_DIR, b);

export function listFiles(b: Bucket): string[] {
  const dir = bucketDir(b);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => path.join(dir, f));
}

export function readQuestions(file: string): TriviaQuestion[] {
  if (!existsSync(file)) return [];
  const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(data)) throw new Error(`${file} must contain a JSON array`);
  return data as TriviaQuestion[];
}

/** Writes atomically (temp file + rename) so a crash mid-review never leaves a half-written file. */
export function writeQuestions(file: string, questions: TriviaQuestion[]): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(questions, null, 2) + '\n');
  renameSync(tmp, file);
}

export function readBucket(b: Bucket): TriviaQuestion[] {
  return listFiles(b).flatMap(readQuestions);
}

/** Approved and rejected questions are stored one file per category. */
export const categoryFile = (b: 'approved' | 'rejected', c: Category) => path.join(bucketDir(b), `${c}.json`);

/** Every question we already have or already turned down, so the generator can avoid repeats. */
export function allKnownQuestions(): TriviaQuestion[] {
  return [...readBucket('pending'), ...readBucket('approved'), ...readBucket('rejected')];
}

// ---------- stats ----------

export type Counts = Record<Category, Record<Difficulty, number>>;

export function countByCategoryAndDifficulty(qs: TriviaQuestion[]): Counts {
  const counts = Object.fromEntries(CATEGORY_IDS.map((c) => [c, { 1: 0, 2: 0, 3: 0 }])) as Counts;
  for (const q of qs) {
    const row = counts[q.category];
    if (row) row[q.difficulty] += 1;
  }
  return counts;
}

/** Split a batch 30/40/30 easy/medium/hard, matching the quiz ramp of 3/4/3. */
export function difficultyMix(count: number): Record<Difficulty, number> {
  const easy = Math.round(count * DIFFICULTY_SHARE[1]);
  const hard = Math.round(count * DIFFICULTY_SHARE[3]);
  return { 1: easy, 2: count - easy - hard, 3: hard };
}

export function targetFor(d: Difficulty): number {
  return Math.round(TARGET_PER_CATEGORY * DIFFICULTY_SHARE[d]);
}
