/** Tasks with real key presses. */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { change, still } from './card';
import { focused, type Stop } from './measure';
import { control, enter } from './states';

/** Presses Tab until the focus leaves the card. */
async function tabThrough(page: Page, press: 'Tab' | 'Shift+Tab' = 'Tab'): Promise<Stop[]> {
  const stops: Stop[] = [];
  for (let n = 0; n < 60; n++) {
    await page.keyboard.press(press);
    const stop = await focused(page);
    if (!stop) {
      if (stops.length > 0) return stops;
      continue;
    }
    stops.push(stop);
  }
  throw new Error('The focus does not leave the card');
}
const text = (card: Locator) => card.locator('.details .step');

test('A11Y-1 A11Y-23: read a burn, choose a range and a day, only with the keyboard', async ({
  page,
}) => {
  const card = await enter(page, 'card');
  const go = async (name: string) => {
    for (let n = 0; n < 20 && (await focused(page))?.name !== name; n++) {
      await page.keyboard.press('Tab');
    }
    expect((await focused(page))?.name).toBe(name);
  };
  await go('help');
  await page.keyboard.press('Enter');
  await expect(card.locator('.help')).toBeVisible();
  await go('burns');
  await page.keyboard.press('ArrowLeft');
  await expect(card.locator('.step').first()).toContainText('12:55');
  await expect(control(card, 'burns')).toHaveAttribute('aria-valuetext', /12:55/);
  await go('burnsTable');
  await page.keyboard.press('Space');
  await expect(card.locator('.scroll')).toBeVisible();
  await go('range-30');
  await page.keyboard.press('Enter');
  await go('days');
  await page.keyboard.press('Home');
  await expect(text(card)).toContainText('December 17');
  await page.keyboard.press('End');
  await expect(text(card)).toContainText('Today');
  await page.keyboard.press('ArrowLeft');
  await expect(text(card)).toContainText('Yesterday');
  await go('today');
  await page.keyboard.press('Enter');
  await expect(text(card)).toContainText('Today');
});

test('A11Y-6: the focus follows the order on the screen and leaves the card', async ({ page }) => {
  for (const name of ['card', 'burns as a table', 'days as a table'] as const) {
    await enter(page, name);
    const stops = await tabThrough(page);
    // The controls of one line can differ by a few pixels in height.
    const line = ({ top }: Stop) => Math.round(top / 30);
    for (const [index, stop] of stops.entries()) {
      const before = stops[index - 1];
      if (!before) continue;
      const right = line(stop) === line(before) && stop.left >= before.left;
      expect(line(stop) > line(before) || right, `${before.name} → ${stop.name}`).toBe(true);
    }
    expect(new Set(stops.map(({ name }) => name)).size).toBe(stops.length);
  }
});

test('A11Y-6: the focus stays if its control does something or disappears', async ({ page }) => {
  const card = await enter(page, 'card');
  // The first burn: the button has nothing left to do, but keeps the focus.
  await control(card, 'burns').focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await control(card, 'burn-previous').focus();
  await page.keyboard.press('Enter');
  await expect(control(card, 'burn-previous')).toHaveAttribute('aria-disabled', 'true');
  expect((await focused(page))?.name).toBe('burn-previous');
  // The timeline is replaced by a table.
  await control(card, 'burns').focus();
  await change(card, (element) => {
    element.shadowRoot?.querySelector<HTMLElement>('[data-focus=burnsTable]')?.click();
  });
  await still(page);
  expect(await focused(page)).not.toBeNull();
});

test('A11Y-7: the focused control is fully visible', async ({ page }) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 400 },
  ]) {
    await page.setViewportSize(viewport);
    await enter(page, 'card');
    for (const direction of ['Tab', 'Shift+Tab'] as const) {
      const stops = await tabThrough(page, direction);
      expect(stops.length).toBeGreaterThan(9);
      expect(stops.filter(({ hidden }) => hidden)).toEqual([]);
    }
  }
});

test('A11Y-2 PAST-6: with 30 days on a phone, a tap beside a bar still finds the day', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const card = await enter(page, '30 days');
  const box = await control(card, 'days').boundingBox();
  if (!box) throw new Error('not visible');
  // Between the two charts, above the day before yesterday.
  await control(card, 'days').click({ position: { x: box.width * (27.5 / 30), y: 145 } });
  await expect(text(card)).toContainText('January 13');
});
