// ROADMAP task 5.1 · Generate AI trivia questions into content/trivia/pending/ for human review.
//
//   cd scripts && npm install
//   export ANTHROPIC_API_KEY=...          # your own key (ROADMAP §14 #8); never commit it
//   npx tsx generate-trivia.ts --category science --count 10
//   npx tsx generate-trivia.ts --category all --count 10      # one batch per category
//   npx tsx generate-trivia.ts --category history --dry-run   # print the prompt, no API call
//
// Nothing generated here reaches players until a teammate approves it with review-trivia.ts.

import Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  CATEGORIES,
  CATEGORY_IDS,
  DIFFICULTY_LABEL,
  MAX_CHOICE_CHARS,
  MAX_PROMPT_CHARS,
  allKnownQuestions,
  bucketDir,
  correctAnswer,
  difficultyMix,
  normalize,
  validateQuestion,
  writeQuestions,
  type Category,
  type TriviaQuestion,
} from './lib/trivia.ts';

const MODEL = 'claude-opus-5-5';
/** Bump this whenever SYSTEM_PROMPT or buildUserPrompt changes, so every question records which prompt made it. */
const PROMPT_VERSION = 'trivia-v1';
const MAX_BATCH = 30;

const SYSTEM_PROMPT = `You write multiple-choice trivia questions for a head-to-head mobile quiz game played by college students.
Players get 10 seconds per question and stake virtual coins on the result, so every question must be fair, unambiguous and quick to read.

Rules for every question:
- Exactly one choice is correct, and it must be correct beyond reasonable dispute. If experts or sources disagree, don't write it.
- Timeless only: no "current", "latest", "reigning", "as of", record holders that can change, living people's ongoing careers, or anything that could change in the next few years.
- Prompt: at most ${MAX_PROMPT_CHARS} characters, one sentence, no trick wording, no double negatives.
- Choices: exactly 4, each at most ${MAX_CHOICE_CHARS} characters, all plausible, same type and style (all years, all cities, ...). Never "all of the above" or "none of the above": choice order is shuffled in the game.
- No two questions in a batch may share the same correct answer, and don't repeat or closely paraphrase any question listed as already in the bank.
- Nothing offensive, political, or about tragedies, and nothing that needs an image or audio.
- explanation: one or two sentences a reviewer can use to fact-check the answer quickly.

Difficulty, for a typical college student:
- 1 (easy): most people know it.
- 2 (medium): many people know it, or can reason their way there.
- 3 (hard): specialist or enthusiast knowledge, but still a clear, checkable fact.`;

function buildUserPrompt(category: Category, count: number, existingPrompts: string[]): string {
  const mix = difficultyMix(count);
  const existing = existingPrompts.length
    ? existingPrompts.map((p) => `- ${p}`).join('\n')
    : '(none yet)';
  return `Write ${count} questions in the category "${CATEGORIES[category]}".
Difficulty mix: ${mix[1]} easy (1), ${mix[2]} medium (2), ${mix[3]} hard (3).
Spread them across different subtopics within the category.

Questions already in the bank for this category (do not repeat these):
${existing}`;
}

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          difficulty: { type: 'integer', enum: [1, 2, 3] },
          prompt: { type: 'string' },
          choices: { type: 'array', items: { type: 'string' } },
          answer_index: { type: 'integer', enum: [0, 1, 2, 3] },
          explanation: { type: 'string' },
        },
        required: ['difficulty', 'prompt', 'choices', 'answer_index', 'explanation'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
} as const;

async function generateBatch(client: Anthropic, category: Category, count: number): Promise<TriviaQuestion[]> {
  const known = allKnownQuestions();
  const existingPrompts = known.filter((q) => q.category === category).map((q) => q.prompt);

  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    // Fact accuracy matters more than speed here.
    output_config: { effort: 'high', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
    // If a safety classifier declines, let the API retry on its recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserPrompt(category, count, existingPrompts) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error(`model declined the request (${response.stop_details?.category ?? 'no category'})`);
  }
  if (response.stop_reason === 'max_tokens') {
    throw new Error('response was cut off at max_tokens; try a smaller --count');
  }

  // If a fallback ran, only the text after the last fallback marker belongs to the final answer.
  const lastFallback = response.content.findLastIndex((b) => b.type === 'fallback');
  const text = response.content
    .slice(lastFallback + 1)
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join('');
  const parsed = JSON.parse(text) as { questions: unknown[] };

  // The model that actually answered (differs from MODEL if a fallback ran).
  const generator = `${response.model}/${PROMPT_VERSION}`;
  const seenPrompts = new Set(known.map((q) => normalize(q.prompt)));
  const seenAnswers = new Set<string>();
  const accepted: TriviaQuestion[] = [];

  for (const raw of parsed.questions) {
    const candidate = { ...(raw as object), category };
    const problems = validateQuestion(candidate);
    const q = candidate as Omit<TriviaQuestion, 'id' | 'source' | 'generator' | 'reviewed_by'>;
    if (problems.length === 0 && seenPrompts.has(normalize(q.prompt))) problems.push('duplicate of an existing question');
    if (problems.length === 0 && seenAnswers.has(normalize(correctAnswer(q)))) {
      problems.push('same correct answer as another question in this batch');
    }
    if (problems.length > 0) {
      const label = typeof (raw as { prompt?: unknown }).prompt === 'string' ? (raw as { prompt: string }).prompt : '(no prompt)';
      console.warn(`  ✗ dropped "${label}": ${problems.join('; ')}`);
      continue;
    }
    seenPrompts.add(normalize(q.prompt));
    seenAnswers.add(normalize(correctAnswer(q)));
    accepted.push({ id: randomUUID(), ...q, source: 'ai', generator, reviewed_by: null });
  }

  const u = response.usage;
  console.log(`  tokens: ${u.input_tokens} in / ${u.output_tokens} out`);
  return accepted;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      category: { type: 'string', short: 'c' },
      count: { type: 'string', short: 'n', default: '10' },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help || !values.category) {
    console.log(`Usage: npx tsx generate-trivia.ts --category <${CATEGORY_IDS.join('|')}|all> [--count 10] [--dry-run]`);
    process.exit(values.help ? 0 : 1);
  }
  const categories: Category[] =
    values.category === 'all' ? CATEGORY_IDS : [values.category as Category];
  if (!categories.every((c) => (CATEGORY_IDS as string[]).includes(c))) {
    console.error(`Unknown category "${values.category}". Use one of: ${CATEGORY_IDS.join(', ')}, all`);
    process.exit(1);
  }
  const count = Number(values.count);
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) {
    console.error(`--count must be a whole number from 1 to ${MAX_BATCH}`);
    process.exit(1);
  }

  if (values['dry-run']) {
    for (const c of categories) {
      const existing = allKnownQuestions().filter((q) => q.category === c).map((q) => q.prompt);
      console.log(`===== SYSTEM (${PROMPT_VERSION}) =====\n${SYSTEM_PROMPT}\n\n===== USER: ${c} =====\n${buildUserPrompt(c, count, existing)}\n`);
    }
    return;
  }

  const client = new Anthropic();
  for (const c of categories) {
    const mix = difficultyMix(count);
    console.log(`→ ${c}: asking for ${count} (${mix[1]} ${DIFFICULTY_LABEL[1]} / ${mix[2]} ${DIFFICULTY_LABEL[2]} / ${mix[3]} ${DIFFICULTY_LABEL[3]})`);
    try {
      const questions = await generateBatch(client, c, count);
      if (questions.length === 0) {
        console.warn('  nothing usable in this batch');
        continue;
      }
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const file = path.join(bucketDir('pending'), `${stamp}-${c}.json`);
      writeQuestions(file, questions);
      console.log(`  ✓ saved ${questions.length} to ${path.relative(process.cwd(), file)}`);
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) {
        console.error('  ✗ the API key was rejected. Set ANTHROPIC_API_KEY to your own key.');
        process.exit(1);
      } else if (err instanceof Anthropic.RateLimitError) {
        console.error('  ✗ rate limited; wait a minute and run again.');
      } else if (err instanceof Anthropic.APIError) {
        console.error(`  ✗ API error ${err.status}: ${err.message}`);
      } else {
        console.error(`  ✗ ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
}

await main();
