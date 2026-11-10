// Demo seed (demo/mvp branch only): creates Ava, Ben and Cam with profiles and makes them all
// friends. Deletes nothing and is safe to run again.
//
// Run from the repo root, with the local stack up (see docs/demo-runbook.md):
//   pnpm demo:seed
import { appFor, CAST, type DemoUser, post, readStack, signIn } from './lib.ts';

const stack = readStack();
const app = appFor(stack);

const users: DemoUser[] = [];
for (const person of CAST) {
  const user = await signIn(stack, person.email, person.username);
  await post(app, '/profile/claim', user.token, {
    username: person.username,
    displayName: person.displayName,
  });
  users.push(user);
}

// Asking someone who already asked you accepts their request, so two calls make a friendship.
for (let i = 0; i < users.length; i++) {
  for (let j = i + 1; j < users.length; j++) {
    const [a, b] = [users[i], users[j]];
    await post(app, '/friends/request', a.token, { username: b.username });
    await post(app, '/friends/request', b.token, { username: a.username });
  }
}

for (const u of users) console.log(`${u.username.padEnd(4)} ${u.email}  ${u.id}`);
console.log('Seeded. Sign in on the simulator as ava@example.com (code in Mailpit).');
Deno.exit(0);
