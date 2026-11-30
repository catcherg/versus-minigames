// Pure module. The short "how a match works" sequence, shown where a screen would otherwise be
// empty. It restates the rules page (`rules-content.ts`); if a rule changes meaning, change both.
export const HOW_A_MATCH_WORKS = [
  'Pick a friend, a game and a stake.',
  'You both put in the same stake. It is locked until the match is over.',
  'You each play the same round, any time in the next 24 hours.',
  'The higher score takes the pot, minus a 10% fee.',
] as const;
