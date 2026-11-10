# Demo runbook (`demo/mvp` branch)

This branch is a demo shortcut. See the warning in `CLAUDE.md`.

## Start everything (four terminals, repo root)

```bash
# 1. Local Supabase (Docker / OrbStack must be running: `orb start`)
pnpm exec supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,logflare,vector,supavisor
pnpm demo:env          # writes the stack's keys for the demo scripts
pnpm demo:seed         # creates Ava, Ben and Cam, all friends (safe to repeat)

# 2. API (keep running)
pnpm exec supabase functions serve api

# 3. Metro (keep running; never with CI=1)
cd apps/mobile && pnpm exec expo start --dev-client --port 8081

# 4. Simulator
xcrun simctl boot "iPhone 17"; open -a Simulator
xcrun simctl install booted ~/Library/Developer/Xcode/DerivedData/Versus-*/Build/Products/Debug-iphonesimulator/Versus.app
xcrun simctl launch booted "$(defaults read ~/Library/Developer/Xcode/DerivedData/Versus-*/Build/Products/Debug-iphonesimulator/Versus.app/Info CFBundleIdentifier)"
```

## Sign in

Sign in as `ava@example.com`. The 6-digit code is in Mailpit: <http://127.0.0.1:54324>.
