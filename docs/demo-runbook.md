# Demo runbook (`demo/mvp` branch)

This branch is a demo shortcut built on 2026-11-10 for the 2026-11-11 presentation. It skipped the
phase plan and review steps (see the warning at the top of `CLAUDE.md`). iOS simulator only.

**What the audience sees:** Ava has 1,000 coins, challenges her friend Ben to a 5-second Tap Race
for 50 coins, both play, the server counts the taps, and the result screen shows the winner at
+40, the loser at −50 and the 10-coin fee, with the wallet updated.

## 1. Start everything (five terminals, from the repo root)

```bash
# Terminal 1: local Supabase. Docker (OrbStack) must be running: `orb start`
pnpm exec supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,logflare,vector,supavisor
pnpm exec supabase db reset     # clean slate: empty database, all migrations applied
pnpm demo:env                   # writes the stack's keys for the demo scripts
pnpm demo:seed                  # creates Ava, Ben and Cam, all friends, 1,000 coins each

# Terminal 2: API (keep it running)
pnpm exec supabase functions serve api

# Terminal 3: Metro (keep it running; never with CI=1)
cd apps/mobile && pnpm exec expo start --dev-client --port 8081

# Terminal 4: the bot (keep it running). Ben and Cam accept every challenge and play it at once
pnpm demo:bot

# Terminal 5: simulator
xcrun simctl boot "iPhone 17"; open -a Simulator
xcrun simctl install booted ~/Library/Developer/Xcode/DerivedData/Versus-*/Build/Products/Debug-iphonesimulator/Versus.app
xcrun simctl launch booted com.versusminigames.app
xcrun simctl openurl booted "versus://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081"
```

Check before going on: `curl http://127.0.0.1:54321/functions/v1/api/health` returns `"status":"ok"`.

## 2. Sign in as Ava

1. If the app opens on "Pick a username" (an old session from before the reset), tap
   **Use a different email** (twice if the keyboard was open).
2. Type `ava@example.com`, tap **Send code**.
3. Read the 6-digit code in Mailpit: <http://127.0.0.1:54324>. Type it.
4. Home shows **Hi, Ava** and **1,000** coins.

Do this before the presentation, not live. `db reset` signs nobody out on the phone, but it deletes
the user, so sign in again after every reset.

## 3. Live click path

| Step | Do | Say / what shows |
|---|---|---|
| 1 | Home tab | 1,000 virtual coins, no cash value. |
| 2 | Home → **Play a friend** → **Challenge** next to Ben (also on the Friends tab) | Friends only. |
| 3 | Stake **50** is preselected | Pot 100, fee 10, winner receives 90. |
| 4 | **Send challenge · lock 50 coins** | Back on Home: balance is **950**. The stake is in escrow. |
| 5 | Nothing: the bot terminal does it | Within a second Ben accepts (his 50 is locked too), then plays a random 10 to 22 taps. Takes about 6 s. Home shows **Ready to play**. |
| 6 | Home → **Play** → **Start** → tap the big button for 5 s | "Counted by the server" follows the big number. The phone only sends taps. |
| 7 | Result screen appears by itself | **You won! 30 – 8**, Your coins **+40**, New balance **1,040**. |
| 8 | Terminal: `pnpm demo:opponent status` | ava 1040 · ben 950 · house 10 · `ledger_invariant() = 0`. |

The bot is a terminal script that calls the same API routes as the app. It is not an in-app AI
opponent (the roadmap allows only the Darts Bot), and it stays on this branch.

Without the bot you can drive Ben by hand: `pnpm demo:opponent play 8` (stop the bot first, or it
plays before you do). Steps 5 and 6 can be swapped: if Ava plays first, the result screen says "Waiting for your
opponent" (Ben's score stays hidden) and flips to the result when Ben finishes.

To show the other direction (an incoming challenge with **Accept** on Home):

```bash
pnpm demo:opponent challenge 50    # Ben challenges Ava; accept it on Home, then play
pnpm demo:opponent play 8          # Ben plays his round
```

`pnpm demo:opponent play <taps>`: pick a small number (3 to 10) so Ava wins, or 60 so Ben wins.
Equal scores are a draw: both stakes come back and there is no fee.

## 4. If something goes wrong

- **"Can't reach Versus" / spinner:** terminal 2 (API) or Docker stopped. Restart, then pull to refresh.
- **App shows an old screen:** Metro was started with `CI=1`. Restart it without.
- **Balance looks wrong or there are stray matches:** run the three reset lines from terminal 1
  again (`db reset`, `demo:env`, `demo:seed`) and sign in again as Ava.
- **A match is stuck on "Ready to play":** nothing sweeps old matches on this branch. Reset.

## 5. Recorded run (2026-11-10, iPhone 17 simulator, local stack)

Fresh `db reset` + `demo:seed`, signed in as Ava with the emailed code.

| After | ava | ben | house | `ledger_invariant()` |
|---|---|---|---|---|
| Seed | 1000 | 1000 | 0 | 0 |
| Ava sends a 50-coin challenge from the app | 950 | 1000 | 0 | 0 |
| Ben accepts (script) | 950 | 950 | 0 | 0 |
| Both play: Ava 0, Ben 27 → Ben wins | 950 | 1040 | 10 | 0 |
| Ben challenges, Ava accepts in the app, both score 3 → draw | 950 | 1040 | 10 | 0 |

Ledger after the first match: 3 `grant`, 2 `stake_lock`, 1 `settle` transactions.
`matches.result` = `{"pot": 100, "fee": 10, "winner_receives": 90, "scores": {ben: 27, ava: 0}}`.
Screenshots: `docs/evidence/demo-mvp/` (`result-lost.jpg`, `playing.jpg`, `waiting.jpg`,
`result-draw.jpg`).

Notes on that run:

- Ava scored 0 in the first match because the automated taps landed before the round had started.
  In the second match the taps registered (4 on the phone, 3 counted by the server: two arrived
  under 40 ms apart, which the rules do not count).
- **Not seen on the simulator:** the "You won" screen. The win path is covered by the API
  integration test (`winner +40, loser −50, house +10`) and uses the same screen as the loss.
- Automated checks at the time: pgTAP 9 files pass (including 24 wallet and 46 match assertions),
  Vitest 16 (game-core) + 53 (app), Deno 35 unit + 60 integration.

## 6. Recording the demo yourself

1. Start everything from section 1, including `pnpm demo:bot`. The bot accepts friend requests and
   challenges and plays its round, so nothing needs a terminal while you record.
2. In the Simulator app press **⌘R** (File → Record Screen) to start, and click the stop button in
   the Simulator toolbar to finish. A thumbnail appears: right-click it → **Save as…**. That gives
   a `.mov`; to get an `.mp4`, record from a terminal instead:

   ```bash
   xcrun simctl io booted recordVideo --codec h264 ~/Desktop/versus-demo.mp4   # Ctrl+C to stop
   ```

3. To show sign-up and adding a friend, sign in with an email nobody has used (for example
   `you@example.com`; the code is in Mailpit), then search `ben` on the Friends tab and tap **Add**.
   The bot accepts within a second or two: switch to Home and back to Friends to see it.
