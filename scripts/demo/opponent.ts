// Demo opponents (demo/mvp branch only): Ben and Cam, played from the terminal.
// They use the same API routes as the app and send taps only; the server counts them.
//
//   pnpm demo:bot                      BOT MODE: keep running. Ben and Cam accept every friend
//                                      request and every challenge, and play each match straight
//                                      away with a random 10 to 22 taps.
//   pnpm demo:opponent play 8          one-off: Ben accepts Ava's challenge and plays 8 taps
//   pnpm demo:opponent challenge 50    Ben challenges Ava for 50 coins (accept it in the app)
//   pnpm demo:opponent status          balances, house fee total and ledger_invariant()
import type { MatchActionResponse } from '../../supabase/functions/api/contract.ts';
import { adminClient, appFor, CAST, type DemoUser, post, readStack, signIn } from './lib.ts';

const stack = readStack();
const app = appFor(stack);
const admin = adminClient(stack);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const [command = 'play', arg] = Deno.args;
const [AVA, ...BOTS] = CAST;

async function status() {
  const { data: accounts } = await admin
    .from('accounts')
    .select('kind, balance, user_id')
    .in('kind', ['user', 'house', 'mint']);
  const { data: profiles } = await admin.from('profiles').select('id, username');
  const name = (id: string | null) => profiles?.find((p) => p.id === id)?.username ?? '';
  for (const a of accounts ?? []) {
    console.log(`${(a.kind === 'user' ? name(a.user_id) : a.kind).padEnd(8)} ${a.balance}`);
  }
  const { data: invariant } = await admin.rpc('ledger_invariant');
  console.log(`ledger_invariant() = ${invariant}`);
}

/** Accepts every pending challenge to `bot`, then plays every round it has not finished. */
async function play(bot: DemoUser, taps: () => number): Promise<boolean> {
  const pending = await admin
    .from('matches')
    .select('id, stake')
    .eq('opponent_id', bot.id)
    .eq('status', 'pending');
  for (const m of pending.data ?? []) {
    await post(app, `/challenges/${m.id}/respond`, bot.token, { accept: true });
    console.log(`${bot.username} accepted the ${m.stake}-coin challenge and locked the stake.`);
  }

  const waiting = await admin
    .from('match_players')
    .select('match_id, status, matches!inner(status)')
    .eq('user_id', bot.id)
    .neq('status', 'finished')
    .eq('matches.status', 'active');
  if (!waiting.data?.length) return false;

  for (const { match_id: id } of waiting.data) {
    const count = taps();
    await post(app, `/matches/${id}/start`, bot.token, {});
    const startedAt = Date.now();
    let last: MatchActionResponse | null = null;
    for (let i = 0; i < count && Date.now() - startedAt < 4_500; i++) {
      last = await post<MatchActionResponse>(app, `/matches/${id}/action`, bot.token, {
        action: { type: 'tap' },
      });
      await sleep(45);
    }
    // After the window an action no longer counts: it closes the round.
    await sleep(Math.max(0, 5_300 - (Date.now() - startedAt)));
    while (!last?.finished) {
      last = await post<MatchActionResponse>(app, `/matches/${id}/action`, bot.token, {
        action: { type: 'tap' },
      });
      if (!last.finished) await sleep(250);
    }
    console.log(
      `${bot.username} finished with ${last.score} taps. ` +
        (last.settled ? 'Match settled.' : 'Waiting for the other player.'),
    );
  }
  return true;
}

/** Accepts every friend request sent to `bot` (asking someone back accepts their request). */
async function acceptFriends(bot: DemoUser) {
  const { data } = await admin
    .from('friendships')
    .select('requested_by')
    .eq('status', 'pending')
    .neq('requested_by', bot.id)
    .or(`user_a.eq.${bot.id},user_b.eq.${bot.id}`);
  for (const row of data ?? []) {
    const who = await admin.from('profiles').select('username').eq('id', row.requested_by).single();
    if (!who.data) continue;
    await post(app, '/friends/request', bot.token, { username: who.data.username });
    console.log(`${bot.username} accepted a friend request from ${who.data.username}.`);
  }
}

if (command === 'status') {
  await status();
} else if (command === 'challenge') {
  const ben = await signIn(stack, BOTS[0].email, BOTS[0].username);
  const ava = await signIn(stack, AVA.email, AVA.username);
  const stake = Number(arg ?? 50);
  const { matchId } = await post<{ matchId: string }>(app, '/challenges', ben.token, {
    opponentId: ava.id,
    stake,
  });
  console.log(`Ben challenged Ava for ${stake} coins (${matchId}). Accept it on Home.`);
} else if (command === 'play') {
  const ben = await signIn(stack, BOTS[0].email, BOTS[0].username);
  if (!(await play(ben, () => Number(arg ?? 12)))) console.log('Nothing for Ben to play.');
  await status();
} else if (command === 'bot') {
  console.log('Bot mode: Ben and Cam accept and play every challenge. Ctrl+C to stop.');
  const randomTaps = () => 10 + Math.floor(Math.random() * 13);
  for (;;) {
    for (const person of BOTS) {
      try {
        // Sign in each round, so a long-running bot never holds an expired token.
        const bot = await signIn(stack, person.email, person.username);
        await acceptFriends(bot);
        if (await play(bot, randomTaps)) await status();
      } catch (e) {
        console.error(`${person.username}: ${e instanceof Error ? e.message : e}`);
      }
    }
    await sleep(1_000);
  }
} else {
  console.error('usage: pnpm demo:opponent [bot | play <taps> | challenge <stake> | status]');
  Deno.exit(1);
}
Deno.exit(0);
