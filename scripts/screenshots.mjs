/** Writes the README screenshots from the built demo: run `npm run build:demo` first. */
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = 'docs/images';
const executablePath = process.env.CHROMIUM_PATH;

const server = await preview({ configFile: 'vite.demo.config.ts', preview: { port: 4179 } });
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  // Without a GPU, headless Chromium can spin forever while drawing.
  args: ['--disable-gpu'],
});

try {
  for (const theme of ['light', 'dark']) {
    for (const [name, width] of [
      ['phone', 406],
      ['desktop', 876],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        deviceScaleFactor: 2,
        locale: 'en-GB',
        timezoneId: 'UTC',
      });
      // A fixed time keeps the pictures the same from run to run.
      await page.clock.setFixedTime(new Date('2026-01-15T14:00:00Z'));
      await page.goto(`${server.resolvedUrls.local[0]}?bar=0&theme=${theme}`);
      const card = page.locator('boiler-cycle-card');
      await card.locator('.choice').nth(1).waitFor();
      await card.screenshot({ path: `${OUT}/${name}-${theme}.png` });
      await page.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
