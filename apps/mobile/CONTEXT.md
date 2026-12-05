# Mobile App (`apps/mobile/`)

Expo Router iOS mobile client: screens, native tabs, theme tokens, shared UI primitives, typed API client, and game renderers.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Expo SDK rules | `AGENTS.md` | Full file | Expo SDK versioned docs rule, CNG, EAS, Expo Router |
| Mobile UI rules | `../../docs/references/mobile-ui.md` | Relevant section (Design System, Navigation, API, Unit Tests) | Theme tokens, dark mode, native tabs, `publicState` |
| Simulator QA | `../../docs/references/simulator-qa.md` | Relevant section (only when running simulator) | iPhone 17 Metro, env overrides, deep links, dark mode check |
| Hard rules | `../../docs/references/non-negotiables.md` | Non-Negotiables (#2, #9, #12, #13), Working Agreement (iOS only) | Client sends inputs only; iOS focus |
| API contract | `../../supabase/functions/api/contract.ts` | Relevant request/response types | Source of truth for `src/api/types.ts` |

## Process

1. Check `AGENTS.md` before using any Expo, EAS, or React Native API; verify against the pinned SDK version in `package.json`.
2. Build screens using tokens from `src/theme` and primitives from `src/ui`; place routes in `src/app/` and game renderers in `src/games/<kebab-name>/`.
3. Keep unit-testable pure logic separate from React Native/Expo imports and cover it with Vitest in `src/**/*.test.ts`.
4. Run `pnpm lint && pnpm typecheck && pnpm test`.
5. For any UI change, verify on the iPhone 17 iOS simulator in both light and dark appearance and capture evidence screenshots in `docs/evidence/`.

## Audit

| Check | Pass Condition |
|-------|---------------|
| Design tokens | Zero hardcoded hex colors or one-off button styles in screens |
| Light and dark mode | Verified via `xcrun simctl ui booted appearance dark` and `light`; stack headers use `useStackHeader()` |
| Pure unit tests | No `src/**/*.test.ts` imports React Native or Expo modules |
| Static checks | `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Screens and renderers | `src/app/`, `src/games/<game>/`, `src/ui/` | Strict TSX |
| Pure logic tests | `src/**/*.test.ts` | Vitest |
| UI verification evidence | `../../docs/evidence/<topic>/` | PNG screenshots |
