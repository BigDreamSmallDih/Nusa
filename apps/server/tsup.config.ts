import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs'],
  target: 'node20',
  clean: true,
  // The shared package ships TypeScript source, so it must be bundled into the server build.
  noExternal: ['@nusa/shared'],
});
