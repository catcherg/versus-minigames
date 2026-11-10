// Demo opponent (demo/mvp branch only): plays the second player, Ben, from the terminal.
// Ben uses the same API routes as the app and sends taps only; the server counts them.
//
//   pnpm demo:opponent                 accept Ava's pending challenge (if any), then play 12 taps
//   pnpm demo:opponent play 30         same, with 30 taps (max about 60 in the 5 s window)
//   pnpm demo:opponent challenge 50    Ben challenges Ava for 50 coins (accept it in the app)
//   pnpm demo:opponent status          balances, house fee total and ledger_invariant()
import type { MatchActionResponse } from '../../supabase/functions/api/contract.ts';
import { adminClient, appFor, CAST, post, readStack, signIn } from './lib.ts';

const stack = readStack();
const app = appFor(stack);
const admin = adminClient(stack);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const [command = 'play', arg] = Deno.args;

const ben = await signIn(stack, CAST[1].email, CAST[1].username);
const ava = await signIn(stack, CAST[0].email, CAST[0].username);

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

async function play(taps: number) {
  // Accept the newest pending challenge to Ben, if there is one.
  const pending = await admin
    .from('matches')
    .select('id, stake')
    .eq('opponent_id', ben.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1);
  for (const m of pending.data ?? []) {
    await post(app, `/challenges/${m.id}/respond`, ben.token, { accept: true });
    console.log(`Ben accepted the ${m.stake}-coin challenge and locked his stake.`);
  }

  // Play every active match where Ben has not finished yet.
  const waiting = await admin
    .from('match_players')
    .select('match_id, status, matches!inner(status)')
    .eq('user_id', ben.id)
    .neq('status', 'finished')
    .eq('matches.status', 'active');
  if (!waiting.data?.length) return console.log('Nothing for Ben to play.');

  for (const { match_id: id } of waiting.data) {
    await post(app, `/matches/${id}/start`, ben.token, {});
    const startedAt = Date.now();
    let last: MatchActionResponse | null = null;
    for (let i = 0; i < taps && Date.now() - startedAt < 4_500; i++) {
      last = await post<MatchActionResponse>(app, `/matches/${id}/action`, ben.token, {
        action: { type: 'tap' },
      });
      await sleep(45);
    }
    console.log(`Ben tapped; the server counted ${last?.score ?? 0}. Waiting for the 5 s window…`);
    // After the window an action no longer counts: it closes Ben's round.
    await sleep(Math.max(0, 5_300 - (Date.now() - startedAt)));
    while (!last?.finished) {
      last = await post<MatchActionResponse>(app, `/matches/${id}/action`, ben.token, {
        action: { type: 'tap' },
      });
      if (!last.finished) await sleep(250);
    }
    console.log(
      `Ben finished with ${last.score}. ` +
        (last.settled ? 'Match settled.' : 'Waiting for Ava to play.'),
    );
  }
}

if (command === 'status') {
  await status();
} else if (command === 'challenge') {
  const stake = Number(arg ?? 50);
  const { matchId } = await post<{ matchId: string }>(app, '/challenges', ben.token, {
    opponentId: ava.id,
    stake,
  });
  console.log(`Ben challenged Ava for ${stake} coins (${matchId}). Accept it on Home.`);
} else if (command === 'play') {
  await play(Number(arg ?? 12));
  await status();
} else {
  console.error('usage: pnpm demo:opponent [play <taps> | challenge <stake> | status]');
  Deno.exit(1);
}
Deno.exit(0);
