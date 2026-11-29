import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./test/setup.ts'],
    // Integration tests share one database, so files must not run in parallel.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
