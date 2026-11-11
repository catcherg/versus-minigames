import { assert, assertEquals } from '@std/assert';
import {
  challengeAccepted,
  challengeReceived,
  matchSettled,
  opponentFinished,
} from './match-pushes.ts';

const M = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

Deno.test('challengeReceived names the challenger, the game and the stake', () => {
  assertEquals(challengeReceived({ matchId: M, stake: 50 }, 'alice', 'Tap Race'), {
    title: 'New challenge',
    body: '@alice challenges you to Tap Race for 50 coins',
    data: { url: `/challenge/${M}` },
  });
});

Deno.test('challengeAccepted sends the challenger to the match', () => {
  assertEquals(challengeAccepted(M, 'bob'), {
    title: 'Challenge accepted',
    body: '@bob accepted. Your turn.',
    data: { url: `/match/${M}` },
  });
});

Deno.test('opponentFinished says whose turn it is and no score', () => {
  assertEquals(opponentFinished(M, 'bob'), {
    title: 'Your turn',
    body: '@bob has played their round',
    data: { url: `/match/${M}` },
  });
});

Deno.test('matchSettled carries no score, winner or coin amount', () => {
  const push = matchSettled(M);
  assertEquals(push, {
    title: 'Match finished',
    body: 'See how it went',
    data: { url: `/match/${M}/results` },
  });
  const text = `${push.title} ${push.body}`;
  assert(!/\d/.test(text), 'no number of any kind');
  assert(!/won|lost|win|lose|coin|score/i.test(text));
});

Deno.test('no push talks about betting or suggests a stake', () => {
  const all = [
    challengeReceived({ matchId: M, stake: 500 }, 'alice', 'Tap Race'),
    challengeAccepted(M, 'bob'),
    opponentFinished(M, 'bob'),
    matchSettled(M),
  ];
  for (const push of all) {
    assert(!/\bbet|wager|gambl|stake more|raise|double/i.test(`${push.title} ${push.body}`));
  }
});
