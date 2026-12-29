import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{apps,packages}/*/test/**/*.test.ts'],
    // Hashing passwords is slow on purpose, and more so on a busy computer.
    testTimeout: 15_000,
    globalSetup: 'apps/api/test/global-setup.ts',
  },
});
