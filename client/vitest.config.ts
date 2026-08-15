import { defineConfig } from 'vitest/config';

// Tests actuales son puros (no React). Si agregás RTL, mergear con vite.config.ts.
export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.{ts,tsx}'],
    globals: true,
    setupFiles: ['./tests/setup.ts'],
  },
});
