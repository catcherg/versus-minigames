// ROADMAP task 5.1 · Human review of AI-generated trivia: approve, edit or reject each pending question.
//
//   cd scripts
//   npx tsx review-trivia.ts                       # reviewer name taken from `git config user.name`
//   npx tsx review-trivia.ts --reviewer Arman      # or set it explicitly
//   npx tsx review-trivia.ts --category history    # only review one category
//   npx tsx review-trivia.ts --stats               # progress toward the 300-question target
//
// Each decision is saved immediately: approved → content/trivia/approved/<category>.json,
// rejected → content/trivia/rejected/<category>.json (kept so the generator never re-suggests it).
// Reject anything time-sensitive, disputable, ambiguous or with more than one defensible answer.

import { execFileSync } from 'node:child_process';
import { unlinkSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import {
  CATEGORIES,
  CATEGORY_IDS,
  DIFFICULTY_LABEL,
  TARGET_PER_CATEGORY,
  categoryFile,
  countByCategoryAndDifficulty,
  listFiles,
  normalize,
  readBucket,
  readQuestions,
  targetFor,
  validateQuestion,
  writeQuestions,
  type Category,
  type Difficulty,
  type TriviaQuestion,
} from './lib/trivia.ts';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

// ---------- input ----------

// We queue lines ourselves instead of using rl.question(): with pasted or piped input, lines that
// arrive before the next question is asked would otherwise be dropped.
const rl = createInterface({ input: process.stdin, terminal: process.stdin.isTTY ?? false });
const lines: string[] = [];
let waiting: ((line: string | null) => void) | null = null;
let inputClosed = false;
rl.on('line', (line) => {
  if (waiting) {
    const resolve = waiting;
    waiting = null;
    resolve(line);
  } else lines.push(line);
});
rl.on('close', () => {
  inputClosed = true;
  waiting?.(null);
  waiting = null;
});

/** Ask a question; returns null when input has ended (Ctrl+D or end of a piped file). */
function ask(prompt: string): Promise<string | null> {
  process.stdout.write(prompt);
  const next = lines.shift();
  if (next !== undefined) return Promise.resolve(next.trim());
  if (inputClosed) return Promise.resolve(null);
  return new Promise((resolve) => {
    waiting = (line) => resolve(line === null ? null : line.trim());
  });
}

/** Ask with a default: pressing Enter keeps the current value. */
async function askDefault(label: string, current: string): Promise<string | null> {
  const answer = await ask(`  ${label} [${current}]: `);
  if (answer === null) return null;
  return answer === '' ? current : answer;
}

// ---------- display ----------

function show(q: TriviaQuestion, position: string, approvedPrompts: Set<string>): void {
  console.log(`\n──────── ${position} · ${CATEGORIES[q.category]} · ${DIFFICULTY_LABEL[q.difficulty]} (${q.difficulty}) ────────`);
  console.log(`  ${q.prompt}\n`);
  q.choices.forEach((c, i) => console.log(`   ${i === q.answer_index ? '✔' : ' '} ${LETTERS[i]}) ${c}`));
  console.log(`\n  Why: ${q.explanation}`);
  console.log(`  Generator: ${q.generator ?? 'n/a'}`);
  if (approvedPrompts.has(normalize(q.prompt))) console.log('  ⚠ An approved question already has this exact prompt.');
  const problems = validateQuestion(q);
  if (problems.length) console.log(`  ⚠ Problems: ${problems.join('; ')}`);
}

function printStats(): void {
  const counts = countByCategoryAndDifficulty(readBucket('approved'));
  const pending = readBucket('pending').length;
  const rejected = readBucket('rejected').length;
  const t = (d: Difficulty) => targetFor(d);
  console.log(`\nApproved questions (target ${TARGET_PER_CATEGORY}/category = ${t(1)} easy / ${t(2)} medium / ${t(3)} hard)`);
  console.log('  category        easy    medium  hard    total');
  let grand = 0;
  for (const c of CATEGORY_IDS) {
    const r = counts[c];
    const total = r[1] + r[2] + r[3];
    grand += total;
    const cell = (d: Difficulty) => `${r[d]}/${t(d)}`.padEnd(8);
    console.log(`  ${c.padEnd(16)}${cell(1)}${cell(2)}${cell(3)}${total}/${TARGET_PER_CATEGORY}`);
  }
  console.log(`  ${'all'.padEnd(16)}${''.padEnd(24)}${grand}/${TARGET_PER_CATEGORY * CATEGORY_IDS.length}`);
  console.log(`Pending: ${pending} · Rejected so far: ${rejected}\n`);
}

// ---------- edit ----------

async function edit(q: TriviaQuestion): Promise<TriviaQuestion | null> {
  console.log('\n  Editing. Press Enter to keep a value.');
  const draft: TriviaQuestion = { ...q, choices: [...q.choices] };
  for (;;) {
    const prompt = await askDefault('Question', draft.prompt);
    if (prompt === null) return null;
    draft.prompt = prompt;
    for (let i = 0; i < 4; i++) {
      const c = await askDefault(`Choice ${LETTERS[i]}`, draft.choices[i]!);
      if (c === null) return null;
      draft.choices[i] = c;
    }
    const letter = await askDefault('Correct choice (A–D)', LETTERS[draft.answer_index]);
    if (letter === null) return null;
    const idx = LETTERS.indexOf(letter.toUpperCase() as (typeof LETTERS)[number]);
    if (idx >= 0) draft.answer_index = idx as TriviaQuestion['answer_index'];
    const diff = await askDefault('Difficulty (1 easy, 2 medium, 3 hard)', String(draft.difficulty));
    if (diff === null) return null;
    if (diff === '1' || diff === '2' || diff === '3') draft.difficulty = Number(diff) as Difficulty;
    const cat = await askDefault(`Category (${CATEGORY_IDS.join(', ')})`, draft.category);
    if (cat === null) return null;
    if ((CATEGORY_IDS as string[]).includes(cat)) draft.category = cat as Category;
    const why = await askDefault('Explanation', draft.explanation);
    if (why === null) return null;
    draft.explanation = why;

    const problems = validateQuestion(draft);
    if (problems.length === 0) return draft;
    console.log(`  ⚠ Still not valid: ${problems.join('; ')}. Let's go round again.`);
  }
}

// ---------- save ----------

function appendTo(file: string, q: TriviaQuestion): void {
  writeQuestions(file, [...readQuestions(file), q]);
}

/** Remove one question from its pending file; delete the file once it's empty. */
function removeFromPending(file: string, id: string): void {
  const rest = readQuestions(file).filter((x) => x.id !== id);
  if (rest.length === 0) unlinkSync(file);
  else writeQuestions(file, rest);
}

// ---------- main ----------

function defaultReviewer(): string | undefined {
  try {
    return execFileSync('git', ['config', 'user.name'], { encoding: 'utf8' }).trim() || undefined;
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      reviewer: { type: 'string', short: 'r' },
      category: { type: 'string', short: 'c' },
      stats: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log('Usage: npx tsx review-trivia.ts [--reviewer <name>] [--category <id>] [--stats]');
    return;
  }
  if (values.stats) {
    printStats();
    return;
  }
  if (values.category && !(CATEGORY_IDS as string[]).includes(values.category)) {
    console.error(`Unknown category "${values.category}". Use one of: ${CATEGORY_IDS.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const reviewer = values.reviewer ?? defaultReviewer();
  if (!reviewer) {
    console.error('Who is reviewing? Pass --reviewer <name> (or set `git config user.name`).');
    process.exitCode = 1;
    return;
  }

  const queue = listFiles('pending').flatMap((file) =>
    readQuestions(file)
      .filter((q) => !values.category || q.category === values.category)
      .map((q) => ({ file, q })),
  );
  if (queue.length === 0) {
    console.log('Nothing to review. Generate some with generate-trivia.ts first.');
    printStats();
    return;
  }

  console.log(`Reviewing as "${reviewer}". ${queue.length} pending question(s).`);
  console.log('For each one: [a]pprove · [e]dit then approve · [r]eject · [s]kip · [q]uit');
  console.log('Reject anything time-sensitive, disputable, ambiguous, or with two defensible answers.');

  const approvedPrompts = new Set(readBucket('approved').map((q) => normalize(q.prompt)));
  const tally = { approved: 0, edited: 0, rejected: 0, skipped: 0 };

  for (let i = 0; i < queue.length; i++) {
    const { file, q } = queue[i]!;
    show(q, `${i + 1}/${queue.length}`, approvedPrompts);

    let done = false;
    while (!done) {
      const choice = await ask('\n  [a/e/r/s/q] > ');
      if (choice === null || choice.toLowerCase() === 'q') {
        console.log('\nStopping. Everything decided so far is saved.');
        console.log(`This session: ${tally.approved} approved (${tally.edited} edited), ${tally.rejected} rejected, ${tally.skipped} skipped.`);
        printStats();
        return;
      }
      switch (choice.toLowerCase()) {
        case 'a': {
          if (validateQuestion(q).length) {
            console.log('  This question has problems; use [e]dit to fix it or [r]eject it.');
            break;
          }
          appendTo(categoryFile('approved', q.category), { ...q, reviewed_by: reviewer });
          removeFromPending(file, q.id);
          approvedPrompts.add(normalize(q.prompt));
          tally.approved++;
          console.log('  ✓ approved');
          done = true;
          break;
        }
        case 'e': {
          const edited = await edit(q);
          if (!edited) break;
          // A human rewrite is still AI-originated; `generator` keeps the provenance.
          appendTo(categoryFile('approved', edited.category), { ...edited, reviewed_by: reviewer });
          removeFromPending(file, q.id);
          approvedPrompts.add(normalize(edited.prompt));
          tally.approved++;
          tally.edited++;
          console.log('  ✓ edited and approved');
          done = true;
          break;
        }
        case 'r': {
          const reason = await ask('  Reason (e.g. time-sensitive, disputable, two answers, too easy): ');
          if (reason === null) break;
          appendTo(categoryFile('rejected', q.category), { ...q, reviewed_by: reviewer, reject_reason: reason || 'unspecified' });
          removeFromPending(file, q.id);
          tally.rejected++;
          console.log('  ✗ rejected');
          done = true;
          break;
        }
        case 's':
          tally.skipped++;
          console.log('  → skipped (stays pending)');
          done = true;
          break;
        default:
          console.log('  Type a, e, r, s or q.');
      }
    }
  }

  console.log(`\nAll done. ${tally.approved} approved (${tally.edited} edited), ${tally.rejected} rejected, ${tally.skipped} skipped.`);
  console.log(`Files: ${path.relative(process.cwd(), path.dirname(categoryFile('approved', 'science')))}/`);
  printStats();
}

try {
  await main();
} finally {
  rl.close();
}
