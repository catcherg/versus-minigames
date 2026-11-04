import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countByCategoryAndDifficulty, difficultyMix, normalize, targetFor, validateQuestion, type TriviaQuestion } from './trivia.ts';

const good = (): TriviaQuestion => ({
  id: '00000000-0000-4000-8000-000000000000',
  category: 'geography',
  difficulty: 1,
  prompt: 'What is the capital city of Japan?',
  choices: ['Tokyo', 'Kyoto', 'Osaka', 'Nagoya'],
  answer_index: 0,
  explanation: 'Tokyo has been the capital since 1868.',
  source: 'ai',
  generator: 'claude-opus-5-5/trivia-v1',
  reviewed_by: null,
});

test('a well-formed question has no problems', () => {
  assert.deepEqual(validateQuestion(good()), []);
});

test('rejects wrong number of choices', () => {
  const q = { ...good(), choices: ['Tokyo', 'Kyoto', 'Osaka'] };
  assert.match(validateQuestion(q).join(), /exactly 4/);
});

test('rejects duplicate choices, ignoring case and punctuation', () => {
  const q = { ...good(), choices: ['Tokyo', 'tokyo!', 'Osaka', 'Nagoya'] };
  assert.match(validateQuestion(q).join(), /different/);
});

test('rejects "none of the above" because choices get shuffled', () => {
  const q = { ...good(), choices: ['Tokyo', 'Kyoto', 'Osaka', 'None of the above'] };
  assert.match(validateQuestion(q).join(), /above/);
});

test('rejects bad difficulty, answer index, category and long prompts', () => {
  assert.match(validateQuestion({ ...good(), difficulty: 4 }).join(), /difficulty/);
  assert.match(validateQuestion({ ...good(), answer_index: 4 }).join(), /answer_index/);
  assert.match(validateQuestion({ ...good(), category: 'politics' }).join(), /category/);
  assert.match(validateQuestion({ ...good(), prompt: 'x'.repeat(161) }).join(), /160/);
});

test('normalize makes near-identical prompts match', () => {
  assert.equal(normalize('  What is the Capital of JAPAN? '), normalize('what is the capital of japan'));
  assert.equal(normalize('Café'), 'cafe');
});

test('difficulty mix is 3/4/3 for a batch of 10 and always sums to the count', () => {
  assert.deepEqual(difficultyMix(10), { 1: 3, 2: 4, 3: 3 });
  for (let n = 1; n <= 30; n++) {
    const m = difficultyMix(n);
    assert.equal(m[1] + m[2] + m[3], n);
  }
});

test('per-category targets add up to 50 (15/20/15)', () => {
  assert.deepEqual([targetFor(1), targetFor(2), targetFor(3)], [15, 20, 15]);
});

test('counts by category and difficulty', () => {
  const c = countByCategoryAndDifficulty([good(), { ...good(), difficulty: 3 }, { ...good(), category: 'sports' }]);
  assert.deepEqual(c.geography, { 1: 1, 2: 0, 3: 1 });
  assert.deepEqual(c.sports, { 1: 1, 2: 0, 3: 0 });
});
