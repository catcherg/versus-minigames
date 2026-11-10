import { describe, expect, it } from 'vitest';

import { feeExample, RULES_SECTIONS } from './rules-content';

const allText = RULES_SECTIONS.flatMap((s) => [s.title, ...s.body]).join('\n');

describe('feeExample', () => {
  it('matches the economy table in ROADMAP §8', () => {
    expect(feeExample(10)).toEqual({ pot: 20, fee: 2, winnerReceives: 18, winnerNet: 8 });
    expect(feeExample(50)).toEqual({ pot: 100, fee: 10, winnerReceives: 90, winnerNet: 40 });
    expect(feeExample(500)).toEqual({ pot: 1000, fee: 100, winnerReceives: 900, winnerNet: 400 });
  });

  it('rounds the fee down', () => {
    expect(feeExample(15)).toEqual({ pot: 30, fee: 3, winnerReceives: 27, winnerNet: 12 });
  });
});

describe('RULES_SECTIONS', () => {
  it('covers every topic the roadmap asks for, in order', () => {
    expect(RULES_SECTIONS.map((s) => s.title)).toEqual([
      'Coins',
      'Stakes',
      'Winning and the fee',
      'Ties and forfeits',
      'Time limits',
      'Fair play',
      'Ratings and fair matches',
    ]);
  });

  it('gives every section at least one line', () => {
    for (const section of RULES_SECTIONS) expect(section.body.length).toBeGreaterThan(0);
  });

  it('says coins have no cash value and cannot be bought, cashed out or sent', () => {
    expect(allText).toContain('no cash value');
    expect(allText).toMatch(/can't be bought, sold, cashed out or sent/);
  });

  it('shows the worked example with the real numbers', () => {
    expect(allText).toContain('the pot is 100');
    expect(allText).toContain('the fee is 10');
    expect(allText).toContain('the winner receives 90');
  });

  it('never recommends a stake', () => {
    expect(allText).not.toMatch(/recommend|you should stake|bet more|suggest/i);
  });
});
