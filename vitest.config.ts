/// <reference types="node" />
import { existsSync } from 'node:fs';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// Use an installed Chromium if Playwright's own download is not there.
const chromium = [process.env.CHROMIUM_PATH, '/opt/pw-browsers/chromium'].find(
  (path) => path && existsSync(path),
);

export default defineConfig({
  test: {
    projects: [
      {
        test: { name: 'unit', environment: 'node', include: ['test/unit/**/*.test.ts'] },
      },
      {
        test: {
          name: 'component',
          include: ['test/component/**/*.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright(
              chromium
                ? { launchOptions: { executablePath: chromium, args: ['--disable-gpu'] } }
                : {},
            ),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: [
        'src/model/**/*.ts',
        'src/sources/**/*.ts',
        'src/i18n/**/*.ts',
        'src/config.ts',
        'src/facts.ts',
        'src/loader.ts',
        'src/shared/{config,localizer}.ts',
      ],
      thresholds: { branches: 95 },
    },
  },
});
