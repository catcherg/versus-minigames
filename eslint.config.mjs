// @ts-check
import path from 'node:path';
import tseslint from 'typescript-eslint';
import expoConfig from 'eslint-config-expo/flat.js';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      // Other sessions' git worktrees: local, git-ignored copies of the repo.
      '.claude/worktrees/**',
      'apps/mobile/ios/**',
      'apps/mobile/android/**',
      'apps/mobile/.expo/**',
      'apps/mobile/expo-env.d.ts',
      // Deno code is linted by `deno lint` (task 0.3), not ESLint.
      'supabase/**',
      // Owned by a teammate; they opt in to root linting in their own PR.
      'scripts/**',
      'content/**',
    ],
  },

  // Expo's rules (React, hooks, import) for the app only.
  ...expoConfig.map((c) => ({ ...c, files: ['apps/mobile/**/*.{js,jsx,ts,tsx}'] })),

  // Let import/no-unresolved follow the app's tsconfig `@/*` alias. eslint-config-expo depends on
  // eslint-import-resolver-typescript but only configures the node resolver.
  {
    files: ['apps/mobile/**/*.{js,jsx,ts,tsx}'],
    settings: {
      'import/resolver': {
        typescript: { project: path.join(import.meta.dirname, 'apps/mobile/tsconfig.json') },
      },
    },
  },

  // Strict TypeScript rules everywhere.
  ...tseslint.configs.strict,

  {
    files: ['apps/mobile/**/*.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },

  // ROADMAP §3.8 / §3.14: game-core is pure and deterministic.
  {
    files: ['packages/game-core/src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use rng.ts (seeded) in game-core.' },
        { object: 'Date', property: 'now', message: 'Pass time in via ActionContext.' },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'game-core does no I/O.' },
        { name: 'window', message: 'game-core is platform-free.' },
        { name: 'document', message: 'game-core is platform-free.' },
        { name: 'performance', message: 'Pass time in via ActionContext.' },
        { name: 'crypto', message: 'Seeds come from the server; use rng.ts.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-*', 'react/*'], message: 'No React in game-core.' },
            { group: ['@supabase/*'], message: 'No Supabase in game-core.' },
            { group: ['expo', 'expo-*', '@expo/*'], message: 'No Expo in game-core.' },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'No wall-clock time in game-core.',
        },
      ],
    },
  },
);
