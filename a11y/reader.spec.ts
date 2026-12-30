/** What a screen reader gets: the accessibility tree of the browser, and status messages. */
import { expect, test } from '@playwright/test';
import { ENTITIES } from '../test/fixtures/home';
import { change, type Language, setStates } from './card';
import { accessibilityTree, heard, listen } from './measure';
import { control, enter, STATE_NAMES, type StateName } from './states';

// Update with `npm run test:a11y -- --update-snapshots` and read the difference: it is what a
// screen reader user gets.
const SNAPSHOTS: [StateName, Language][] = [
  ['card', 'en'],
  ['card', 'de'],
  ['explanation', 'en'],
  ['days as a table', 'en'],
  ['day with a gap', 'en'],
  ['no connection', 'en'],
  ['no boiler', 'en'],
  ['only the burner', 'en'],
  ['editing', 'en'],
];
for (const [name, language] of SNAPSHOTS) {
  test(`A11Y-18 A11Y-19: accessibility tree of "${name}" (${language})`, async ({ page }) => {
    const card = await enter(page, name, { language });
    expect(await accessibilityTree(card)).toMatchSnapshot(
      `${name.replaceAll(' ', '-')}-${language}.txt`,
    );
  });
}

test('A11Y-18 A11Y-23: a chart says in words what is chosen', async ({ page }) => {
  const card = await enter(page, 'card', { language: 'de' });
  await expect(control(card, 'burns')).toHaveAttribute(
    'aria-valuetext',
    /läuft noch, 44 min Pause/,
  );
  await expect(control(card, 'days')).toHaveAttribute('aria-valuetext', /19 Starts fürs Heizen/);
});

test('A11Y-19: every control has a name that contains its visible text', async ({ page }) => {
  const card = await enter(page, 'another day', { language: 'de' });
  const wrong = await card.evaluate((host) => {
    const clean = (text = '') => text.replace(/\s+/g, ' ').trim().toLowerCase();
    return [...(host.shadowRoot?.querySelectorAll<HTMLElement>('button') ?? [])]
      .filter((button) => {
        const label = button.getAttribute('aria-label');
        const visible = clean(button.textContent);
        return label === null ? visible === '' : !clean(label).includes(visible);
      })
      .map((button) => button.outerHTML.slice(0, 120));
  });
  expect(wrong).toEqual([]);
});

test('A11Y-16: the boiler is gone and comes back, said once each', async ({ page }) => {
  const card = await enter(page, 'card');
  await listen(page);
  const gone = Object.fromEntries(
    Object.values(ENTITIES).map((id) => [id, { state: 'unavailable', attributes: {} }]),
  );
  await setStates(card, gone);
  expect(await heard(page)).toEqual(['No connection to the boiler. The past stays visible.']);
  await setStates(card, {
    [ENTITIES.burngas]: { state: 'off', attributes: {}, last_changed: '2026-01-15T14:00:00Z' },
  });
  expect(await heard(page)).toEqual(['The boiler is connected again.']);
});

test('A11Y-16: another range is said, also twice in a row', async ({ page }) => {
  const card = await enter(page, 'card');
  await listen(page);
  await control(card, 'range-30').click();
  expect((await heard(page)).join()).toMatch(/Dec 17 to Jan 15.*starts per day/);
  await control(card, 'range-30').click();
  expect((await heard(page)).join()).toMatch(/Dec 17 to Jan 15/);
});

test('A11Y-17: live values are not announced', async ({ page }) => {
  const card = await enter(page, 'card');
  await listen(page);
  for (const [power, state] of [
    ['45', 'on'],
    ['0', 'off'],
  ] as const) {
    await setStates(card, {
      [ENTITIES.curburnpow]: { state: power, attributes: {} },
      [ENTITIES.burngas]: { state, attributes: {}, last_changed: '2026-01-15T14:00:30Z' },
    });
  }
  await page.clock.runFor(61_000);
  expect(await heard(page)).toEqual([]);
});

test('A11Y-22: the card says which language it uses', async ({ page }) => {
  const card = await enter(page, 'card');
  const inside = () =>
    card.locator('header').evaluate((element) => element.closest('[lang]')?.getAttribute('lang'));
  await change(card, (element) => element.setConfig({ language: 'de' }));
  expect(await inside()).toBe('de');
  // A language without a translation: English, with English dates.
  await change(card, (element) => element.setConfig({ language: 'fr' }));
  expect(await inside()).toBe('en');
  await expect(card).toContainText('January');
});

test('A11Y-22: a right-to-left page does not turn the card around', async ({ page }) => {
  const card = await enter(page, 'card');
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });
  await expect(card.locator('header')).toHaveCSS('direction', 'ltr');
});

test('USE-5: messages say what to do next', async ({ page }) => {
  const expected: [StateName, RegExp][] = [
    ['no connection', /No connection to the boiler since .*The past stays visible/],
    ['no boiler', /choose the entities yourself in the card settings/],
    ['loading failed', /tries again in a few minutes/],
    ['disabled entities', /Enable them on their device page/],
    ['several boilers', /Choose another one in the card settings/],
    ['no statistics', /check the recorder settings/],
  ];
  for (const [name, text] of expected) {
    const card = await enter(page, name);
    await expect.soft(card.locator('ha-card'), name).toContainText(text, { timeout: 500 });
  }
});

test('USE-3: what a tooltip says is also available without a mouse', async ({ page }) => {
  const card = await enter(page, 'card');
  const titles = await card.evaluate((host) =>
    [...(host.shadowRoot?.querySelectorAll<HTMLElement>('[title]') ?? [])]
      .filter((element) => element.getAttribute('aria-label') !== element.title)
      .map((element) => element.title),
  );
  expect(titles).toEqual([]);
});

test('A11Y-12: every colour has a word, and every symbol a text', async ({ page }) => {
  for (const name of STATE_NAMES) {
    const card = await enter(page, name);
    const alone = await card.evaluate((host) => {
      const root = host.shadowRoot as ShadowRoot;
      return [
        ...[...root.querySelectorAll('.legend i')].map((mark) => mark.parentElement),
        ...root.querySelectorAll('.verdict, .now, .message, .phases li'),
      ]
        .filter((part) => !part?.textContent?.trim())
        .map((part) => part?.outerHTML.slice(0, 100));
    });
    expect(alone, name).toEqual([]);
  }
});
