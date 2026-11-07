# 0002 · Pinned toolchain and library versions for V1

- **Status:** Proposed
- **Date:** 2026-11-04
- **Deciders:** <teammates who approve the PR>
- **Roadmap sections affected:** §4 stack, §6 repo layout (route folder), §0.8 docs-not-memory

## Context

ROADMAP §0.8 asks us to pin versions in Phase 0 and to read the official docs for *those* versions, because Expo, Supabase, Skia and Reanimated change often. Every version below was looked up on 2026-11-04 in the npm registry (`npm view`), the Expo SDK 58 `bundledNativeModules.json` and template, and nodejs.org. None of them came from memory.

Three facts shaped the choices:

1. **typescript-eslint 8.72.1 supports TypeScript `>=4.8.4 <6.1.0`.** TypeScript 7.0.2 is `latest` on npm but fails that peer range, and ESLint crashes with it ([typescript-eslint#12518](https://github.com/typescript-eslint/typescript-eslint/issues/12518)). Expo's SDK 58 template also pins `typescript ~6.0.3`.
2. **ESLint 10 is too new for `eslint-config-expo`.** Its bundled `eslint-plugin-react` and `eslint-plugin-import` declare ESLint `<= 9` as a peer.
3. **pnpm 12 enforces a 24-hour `minimumReleaseAge`.** Expo published a patch batch for SDK 58 on 2026-11-03 between 16:07 and 17:06 UTC. A clean install on 2026-11-04 rejected those versions. We kept the policy on, resolved to the previous patch of the same SDK, and bumped to the expected patches on 2026-11-07 once they were older than 24 h.

## Options considered

1. **Latest everything (TS 7, ESLint 10, newest Expo patches).** Cons: lint toolchain breaks, and it violates the pnpm supply-chain policy.
2. **Latest versions the toolchain and SDK 58 agree on (chosen).** Pros: one coherent set and green peers. Cons: a few versions sit one step behind `latest`.
3. **Exempt Expo from `minimumReleaseAge`.** Cons: weakens a security default for one day's convenience.

## Decision

Pin the following. Versions marked *exact* are exact in `package.json`. Expo-managed packages keep the `~` range `expo install` writes, and the lockfile pins the resolved version.

| Area | Package / tool | Version | Source checked |
|---|---|---|---|
| Runtime | Node.js | 26.x LTS ("Lithium"); `.nvmrc` = `26`, `engines >= 26` | nodejs.org/en/about/previous-releases |
| Package manager | pnpm | 12.16.1 (`packageManager`) | npm registry |
| Language | TypeScript | 6.0.3 *exact* | npm, typescript-eslint peer range, Expo template |
| Mobile | Expo SDK | 58 (`expo` 58.0.23) | npm dist-tags (`latest` = 58.x) |
| Mobile | React Native | 0.88.1 | Expo SDK 58 bundledNativeModules |
| Mobile | React | 19.3.0 (+ `react-dom` overridden to 19.3.0) | Expo SDK 58 bundledNativeModules |
| Mobile | expo-router | 58.0.30 | SDK 58 |
| Mobile | expo-dev-client | ~58.0.18 | SDK 58 |
| Rendering | @shopify/react-native-skia | 2.14.0 | SDK 58 |
| Rendering | react-native-reanimated | 4.7.1 (+ react-native-worklets 0.13.0) | SDK 58 |
| Input | react-native-gesture-handler | 3.3.0 | SDK 58 |
| Data | @supabase/supabase-js | 2.118.0 (resolved from `^2.118.0`) | npm |
| Data | @tanstack/react-query | 5.105.3 | npm |
| State | zustand | 5.0.16 | npm |
| Backend | Supabase CLI | 3.0.0 *exact*, as a root devDependency (`pnpm exec supabase`) | npm (`supabase`) |
| Backend | Postgres (local) | 17 (`supabase/config.toml`) | `supabase init` default |
| Backend | Supabase Edge Runtime Deno | 2 (`edge_runtime.deno_version`) | `supabase init` default |
| Backend | Deno CLI (tests, lint) | 2.9.8 | `deno --version` / deno.com |
| Backend | Hono | 4.13.16 (pinned in task 0.3) | npm |
| Tests | Vitest | 5.1.0 *exact* | npm |
| Lint | ESLint | 9.39.5 *exact* | npm, eslint-config-expo peers |
| Lint | typescript-eslint | 8.72.1 *exact* | npm |
| Lint | eslint-config-expo | ~58.0.4 | SDK 58 |
| Format | Prettier | 3.9.10 *exact* | npm |
| Monitoring | @sentry/react-native | ~8.28.0 (resolved 8.28.0), the SDK 58 bundled version, installed in task 0.7 | SDK 58 bundledNativeModules |
| Builds | eas-cli | 27.4.1, not a dependency: run `pnpm dlx eas-cli@27.4.1` (EAS docs recommend a global install or `npx`); `eas.json` requires `>= 27.4.1` | npm, docs.expo.dev/build/setup |
| Builds | EAS Build Node / pnpm | 26.7.0 / 12.16.1, set in `apps/mobile/eas.json` because the SDK 58 build images default to Node 22 and pnpm 11 | docs.expo.dev/build-reference/infrastructure |
| Fallback bundler | esbuild | 0.28.2 (only if task 0.3 needs it) | npm |
| iOS | Xcode / CocoaPods | Xcode 26.6 with the iOS 26.5 simulator; CocoaPods 1.17.0 (Homebrew) | local |

**Layout refinement (§6):** the Expo SDK 58 template keeps routes in `apps/mobile/src/app/` instead of `apps/mobile/app/`. We follow the SDK convention. Every path in §6 under `apps/mobile/app/` now lives under `apps/mobile/src/app/`.

**pnpm settings location:** pnpm 11+ reads `node_modules` layout settings only from `pnpm-workspace.yaml`. So `nodeLinker: hoisted` (§4) lives there, and there is no `.npmrc`.

## Consequences

- Library docs to consult: docs.expo.dev/versions/v58.0.0, the React Native 0.88 docs, Reanimated 4.x, Skia 2.x, supabase.com/docs (CLI v3, Edge Runtime Deno 2), and hono.dev v4.
- **Upgrade policy:** an Expo SDK upgrade (59+), TypeScript 7, ESLint 10 or a Node major each needs a new ADR. Patch bumps within the same minor ship as an ordinary PR.
- **Release-age lesson:** right after an Expo patch batch, `expo install` can pick versions pnpm 12 won't install yet. Wait 24 h or resolve one patch back, then run `pnpm exec expo install --check` (in `apps/mobile`) afterwards. As of 2026-11-07, `expo-doctor` passes 20/20.
- CI (task 0.5), the devcontainer (task 0.4) and EAS Build (`eas.json`, task 0.7) must use these same Node, pnpm, Deno and Supabase CLI versions.
- **Install scripts:** pnpm 12 fails an install on any dependency build script nobody has reviewed (`strictDepBuilds`). Reviewed decisions live under `allowBuilds` in `pnpm-workspace.yaml`. `@sentry/cli` is set to `false`: its postinstall only downloads a fallback binary when the optional platform package (`@sentry/cli-darwin`, `-linux-x64`, …) is missing, and pnpm installs that package.
