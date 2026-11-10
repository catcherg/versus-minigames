import { assert, assertEquals, assertMatch } from '@std/assert';
import { anonClient, LOOSE, readStack } from './stack.ts';

const stack = readStack();

type Mail = { subject: string; text: string };

/** Polls Mailpit until `email` has `expectCount` messages, then returns the newest one. */
async function waitForMail(email: string, expectCount = 1): Promise<Mail> {
  const query = encodeURIComponent(`to:${email}`);
  for (let attempt = 0; attempt < 50; attempt++) {
    const list = await fetch(`${stack.mailpitUrl}/api/v1/search?query=${query}`);
    const { messages } = (await list.json()) as { messages: { ID: string; Subject: string }[] };
    if (messages.length >= expectCount) {
      const newest = messages[0];
      const detail = await fetch(`${stack.mailpitUrl}/api/v1/message/${newest.ID}`);
      const body = (await detail.json()) as { Text: string; HTML: string };
      return { subject: newest.Subject, text: `${body.Text}\n${body.HTML}` };
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`no email for ${email} after 5 s`);
}

function codeFrom(mail: Mail): string {
  const code = mail.text.match(/\b(\d{6})\b/)?.[1];
  assert(code, 'a 6-digit code is in the email');
  assert(!mail.text.includes('/auth/v1/verify'), 'no sign-in link in the email');
  return code;
}

Deno.test(
  'email OTP: new and returning users get a 6-digit code that signs them in',
  LOOSE,
  async () => {
    const email = `otp-${crypto.randomUUID()}@example.com`;
    const anon = anonClient(stack);

    // New user. Which template Supabase sends depends on auth.email.enable_confirmations: the local
    // stack (off) sends "magic_link", a hosted project with Confirm email on sends "confirmation".
    // Both point at the same code-only file, so accept either subject.
    const sent = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    assertEquals(sent.error, null);
    const first = await waitForMail(email, 1);
    assertMatch(first.subject, /^Your Versus sign-(in|up) code$/);
    const signUp = await anon.auth.verifyOtp({ email, token: codeFrom(first), type: 'email' });
    assertEquals(signUp.error, null);
    assert(signUp.data.session?.access_token);

    // Returning user: the "magic_link" template. Wait out auth.email.max_frequency (1 s).
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    const again = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    assertEquals(again.error, null);
    const second = await waitForMail(email, 2);
    assertEquals(second.subject, 'Your Versus sign-in code');
    const signIn = await anon.auth.verifyOtp({ email, token: codeFrom(second), type: 'email' });
    assertEquals(signIn.error, null);
    assertEquals(signIn.data.user?.id, signUp.data.user?.id);
  },
);

Deno.test('email OTP: a wrong code does not sign in', LOOSE, async () => {
  const email = `otp-${crypto.randomUUID()}@example.com`;
  const anon = anonClient(stack);
  assertEquals((await anon.auth.signInWithOtp({ email })).error, null);
  const code = codeFrom(await waitForMail(email, 1));
  const wrong = code === '000000' ? '000001' : '000000';
  const { data, error } = await anon.auth.verifyOtp({ email, token: wrong, type: 'email' });
  assert(error);
  assertEquals(data.session, null);
});
