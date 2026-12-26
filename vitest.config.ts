import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // the same translating JSX runtime as the game (vite.config.ts)
  resolve: { alias: { '@i18n': path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'client/src/i18n') } },
  oxc: { jsx: { runtime: 'automatic', importSource: '@i18n' } },
  test: { root: '.', include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30000 },
});
