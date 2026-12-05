# Mobile UI and App Conventions

Canonical rules for `apps/mobile/`. For Expo SDK API changes and CNG rules, also check `apps/mobile/AGENTS.md` (do not duplicate its Expo-specific guidance here).

## Design System and Appearance

- **Tokens and shared UI:** Colors, fonts, spacing, and radii come from `apps/mobile/src/theme`. Shared UI primitives (`Button`, `Card`, `FactRow`, `Avatar`, `BoutCard`, `SkeletonRows`) live in `apps/mobile/src/ui`. Screens must never hardcode hex colors or custom button styles.
- **Light and dark mode:** Color tokens are `DynamicColorIOS` pairs so they work inside static `StyleSheet` definitions. The native stack header does not resolve dynamic colors automatically; pass `useStackHeader()` (plain scheme-derived values). Always verify screens in both appearances (`xcrun simctl ui booted appearance dark`).
- **Typography:** The display face is Kanit ExtraBold Italic, loaded in the root layout (`fonts.display`). Use it strictly for titles, scores, and coin amounts. Keep labels, buttons, and data on the system font.
- **Motion:** Use Reanimated (CSS transitions for press feedback, `entering` only for the two authored moments). Do not add entrance animations to ordinary screens or lists.
- **Score layout:** `BoutCard` shrinks scores to remain on one line (Word Race scores reach four or five digits).

## Navigation and Realtime

- **System native tabs:** The tab bar uses `expo-router/native-tabs` with SF Symbols. It renders no header (each tab draws its own title) and insets scroll views automatically. Inside tabs and stack screens with translucent headers, set `contentInsetAdjustmentBehavior="automatic"` on `ScrollView` instead of manual safe-area padding.
- **Expo Router guards (`Stack.Protected`):** Always pass an explicit `redirectTo`. Without it, the default target is the anchor route (`index`), which causes "Unmatched Route" if `index` is also guarded.
- **Post-guard navigation:** Navigating immediately after a root guard flips gets overridden by the guard redirect. Trigger navigation from a screen or layout that mounts only in the new state (for example, invite resume lives in `(tabs)/_layout.tsx`).
- **Root-level Realtime sync:** Realtime hooks (`useMatchesSync`, `useWalletSync`) live in the root layout, not the tabs layout. A cold-start deep link or push notification can open a screen without mounting tabs. Put any hook that must run across all signed-in screens in the root layout.
- **Environment requirement:** The app requires `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `apps/mobile/.env.local` and throws on startup without them. Local values come from `pnpm exec supabase status`.

## Typed API Client and Game Renderers

- **API contract types:** App API types come from `supabase/functions/api/contract.ts` via type-only re-exports in `apps/mobile/src/api/types.ts`. When adding an endpoint, also add its path to `ApiPath` in `apps/mobile/src/api/client.ts`.
- **Game renderers (`src/games/<game>/`):** Renderers receive a new `publicState` object after every server answer; games use that reference change as the "answer arrived" signal.
- **Match routing:** `matchRoute()` in `apps/mobile/src/lib/match-view.ts` decides which screen a match opens.

## App Unit Tests

- App Vitest unit tests (`apps/mobile/src/**/*.test.ts`) cover pure logic modules only.
- Unit tests must never import React Native or Expo runtime modules.
