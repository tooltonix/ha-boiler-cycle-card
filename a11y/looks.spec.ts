/** What can only be seen: contrast, text size, narrow windows, forced colours. */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { ENTITIES } from '../test/fixtures/home';
import { change, setStates, setTheme, still, THEMES, type Theme } from './card';
import { brokenText, contrasts, largeText, wideText } from './measure';
import { control, enter, STATE_NAMES } from './states';

test.describe('A11Y-10 A11Y-11 USE-2 THEME-2: text has a contrast of 4.5:1, graphics 3:1', () => {
  for (const name of STATE_NAMES) {
    test(name, async ({ page }) => {
      const card = await enter(page, name);
      const low: string[] = [];
      for (const theme of Object.keys(THEMES) as Theme[]) {
        await setTheme(page, theme);
        await still(page);
        const all = await contrasts(card);
        expect(all.length).toBeGreaterThan(2);
        for (const { what, ratio, least } of all) {
          if (ratio < least) low.push(`${theme}: ${what} ${ratio}`);
        }
      }
      expect(low).toEqual([]);
    });
  }
});

test('THEME-5: all text uses the font of the theme', async ({ page }) => {
  for (const name of ['card', 'days as a table', 'editing'] as const) {
    const card = await enter(page, name);
    await page.evaluate(() => {
      document.body.style.fontFamily = 'monospace';
    });
    const other = await card.evaluate((host) =>
      [...(host.shadowRoot as ShadowRoot).querySelectorAll('*:not(style)')]
        .filter((element) => getComputedStyle(element).fontFamily !== 'monospace')
        .map(({ localName }) => localName),
    );
    expect(other, name).toEqual([]);
  }
});

/** How many CSS pixels change by at least 3:1 when a control gets the focus. */
async function focusArea(page: Page, target: Locator): Promise<{ changed: number; edge: number }> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error('not visible');
  const clip = { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 };
  const shot = async () => (await page.screenshot({ clip })).toString('base64');
  const before = await shot();
  // Shows the focus as after a press of the Tab key.
  await page.keyboard.press('Shift');
  await target.evaluate((element: HTMLElement) =>
    element.focus({ focusVisible: true } as FocusOptions),
  );
  await still(page);
  const after = await shot();
  const changed = await page.evaluate(
    async (shots) => {
      const pixels = await Promise.all(
        shots.map(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const pen = canvas.getContext('2d') as CanvasRenderingContext2D;
          pen.drawImage(image, 0, 0);
          return pen.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      const [one, two] = pixels as [Uint8ClampedArray, Uint8ClampedArray];
      const light = (data: Uint8ClampedArray, at: number) => {
        const part = (value = 0) =>
          value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4;
        return 0.2126 * part(data[at]) + 0.7152 * part(data[at + 1]) + 0.0722 * part(data[at + 2]);
      };
      let count = 0;
      for (let at = 0; at < one.length; at += 4) {
        const [a, b] = [light(one, at) + 0.05, light(two, at) + 0.05];
        if (Math.max(a, b) / Math.min(a, b) >= 3) count++;
      }
      return count;
    },
    [before, after],
  );
  // Round corners make the way around shorter.
  const radius = await target.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).borderRadius),
  );
  const round = Math.min(radius, box.width / 2, box.height / 2);
  return { changed, edge: 2 * (box.width + box.height) - (8 - 2 * Math.PI) * round };
}

test('A11Y-8: the focus is easy to see', async ({ page }) => {
  const names = [
    'help',
    'burns',
    'burn-previous',
    'burn-next',
    'burnsTable',
    'range-7',
    'range-30',
  ];
  names.push('days', 'today', 'day-previous');
  const card = await enter(page, 'card');
  const weak: string[] = [];
  for (const theme of Object.keys(THEMES) as Theme[]) {
    await setTheme(page, theme);
    for (const name of names) {
      await card.evaluate((host) => (host.shadowRoot?.activeElement as HTMLElement)?.blur());
      await still(page);
      const { changed, edge } = await focusArea(page, control(card, name));
      // 2 px around the whole control, less a part for round corners and smooth edges.
      if (changed < edge * 2 * 0.75) weak.push(`${theme}: ${name} ${changed} of ${edge * 2}`);
    }
  }
  expect(weak).toEqual([]);
});

test('A11Y-2: everything to tap is at least 44 x 44 px', async ({ page }) => {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const card = await enter(page, 'another day');
    const small = await card.evaluate((host) =>
      [...(host.shadowRoot as ShadowRoot).querySelectorAll('button, [role=slider]')]
        .map((element) => ({ element, box: element.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 44 || box.height < 44)
        .map(({ element, box }) => `${element.outerHTML.slice(0, 80)} ${box.width} ${box.height}`),
    );
    expect(small).toEqual([]);
  }
});

const LAYOUTS: Record<
  string,
  { width: number; height: number; prepare?: (card: Locator) => Promise<void> }
> = {
  'A11Y-14: 320 px': { width: 320, height: 844 },
  'A11Y-14: 320 x 256 px': { width: 320, height: 256 },
  'A11Y-13: text at 200 %': { width: 390, height: 844, prepare: largeText },
  'A11Y-13: text at 200 %, desktop': { width: 1280, height: 800, prepare: largeText },
  'A11Y-15: text spacing': { width: 390, height: 844, prepare: wideText },
};
for (const name of STATE_NAMES) {
  test(`A11Y-13 A11Y-14 A11Y-15 USE-3: nothing is cut off or overlaps in "${name}"`, async ({
    page,
  }) => {
    const card = await enter(page, name, { language: 'de' });
    const found: string[] = [];
    for (const [title, { width, height, prepare }] of Object.entries(LAYOUTS)) {
      await page.setViewportSize({ width, height });
      await still(page);
      await prepare?.(card);
      await still(page);
      // What the card has drawn for the larger text is new, so it needs it too.
      if (prepare === largeText) await largeText(card);
      found.push(...(await brokenText(card)).map((problem) => `${title}: ${problem}`));
      await card.evaluate((host) => {
        for (const element of host.shadowRoot?.querySelectorAll<HTMLElement>('[style]') ?? []) {
          element.style.fontSize = '';
        }
      });
      await still(page);
    }
    expect(found).toEqual([]);
  });
}

test('A11Y-13: with large text, charts keep the first and the last label', async ({ page }) => {
  const card = await enter(page, 'card');
  const labels = () =>
    card.locator('.plot text').evaluateAll((all) => all.map(({ textContent }) => textContent));
  expect(await labels()).toEqual(['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']);
  await largeText(card);
  await still(page);
  expect(await labels()).toEqual(['Fri', 'Mon', 'Thu']);
});

test('A11Y-21: forced colours keep bars, lines, states and edges', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const card = await enter(page, 'day with a gap');
  const style = (selector: string, name: string) =>
    card
      .locator(selector)
      .first()
      .evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), name);
  const page_ = await style('ha-card', 'background-color');
  const heating = await style('.timeline .heating', 'fill');
  const water = await style('.timeline .dhw', 'fill');
  expect.soft(heating).not.toBe(page_);
  expect.soft(water).not.toBe(page_);
  expect.soft(water).not.toBe(heating);
  expect.soft(await style('.limit', 'stroke')).not.toBe(page_);
  expect.soft(await style('.selected', 'stroke')).not.toBe(page_);
  expect.soft(await style('.legend .dhw', 'background-color')).toBe(water);
  // Chosen or not differs by more than a shadow, which forced colours remove.
  const width = (name: string) =>
    control(card, name).evaluate((element) => getComputedStyle(element).borderTopWidth);
  expect.soft(await width('range-7')).not.toBe(await width('range-30'));
  await page.keyboard.press('Tab');
  await expect.soft(control(card, 'day-previous')).not.toHaveCSS('border-top-width', '0px');
});

test('A11Y-3: nothing moves', async ({ page }) => {
  const card = await enter(page, 'card');
  const moving = () => card.evaluate((host) => host.shadowRoot?.getAnimations().length);
  expect(await moving()).toBe(0);
  await control(card, 'range-30').click();
  expect(await moving()).toBe(0);
});

test('USE-8: the control that was used stays where it is', async ({ page }) => {
  const card = await enter(page, 'card');
  const moved: string[] = [];
  const stays = async (name: string, use?: () => Promise<unknown>) => {
    const target = control(card, name);
    await target.scrollIntoViewIfNeeded();
    const before = await target.boundingBox();
    await (use ? use() : target.click());
    await still(page);
    const after = await target.boundingBox();
    if (Math.abs((before?.y ?? 0) - (after?.y ?? 0)) > 1) {
      moved.push(`${name}: ${before?.y} → ${after?.y}`);
    }
  };
  for (const name of ['help', 'help', 'burn-previous', 'burn-next', 'range-30', 'range-7']) {
    await stays(name);
  }
  for (const name of ['day-previous', 'day-previous', 'day-next', 'today']) await stays(name);
  await stays('burns', () => page.keyboard.press('Shift'));
  await stays('day-previous', () =>
    setStates(card, {
      [ENTITIES.curburnpow]: { state: '100', attributes: { unit_of_measurement: '%' } },
      [ENTITIES.curflowtemp]: { state: '61.7', attributes: { unit_of_measurement: '°C' } },
    }),
  );
  expect(moved).toEqual([]);
});

test('THEME-1: a new theme changes the colours at once', async ({ page }) => {
  const card = await enter(page, 'card');
  const fill = () =>
    card
      .locator('.timeline .heating')
      .first()
      .evaluate((element) => getComputedStyle(element).fill);
  const before = await fill();
  await setTheme(page, 'custom');
  expect(await fill()).not.toBe(before);
  await change(card, (element) => element.setConfig({}));
});
