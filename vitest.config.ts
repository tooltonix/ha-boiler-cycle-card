import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', environment: 'node', include: ['test/unit/**/*.test.ts'] } },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/model/**/*.ts', 'src/sources/**/*.ts'],
      thresholds: { branches: 95 },
    },
  },
});
