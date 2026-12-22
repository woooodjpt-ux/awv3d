import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/awv3d/',
  build: { chunkSizeWarningLimit: 1000, target: 'es2022' },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
