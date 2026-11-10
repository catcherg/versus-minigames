import { defineConfig } from 'vitest/config';

// Only pure modules are tested here: a test file must not import React Native or Expo code.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
