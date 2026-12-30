import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { COUNTERS, Gateway, START } from './gateway';
import { HomeAssistant, open, type Role } from './home-assistant';

let ha: HomeAssistant;
let gateway: Gateway;
test.beforeAll(({ baseURL }) => {
  ha = new HomeAssistant(baseURL as string);
  gateway = new Gateway(ha);
});

/** Playwright looks inside shadow roots, so plain selectors work. */
async function openCard(page: Page, role: Role, language = 'en'): Promise<Locator> {
  await open(page, role, '/boiler-card', language);
  const card = page.locator('boiler-cycle-card');
  // The timeline and the days.
  await expect(card.locator('.choice')).toHaveCount(2);
  return card;
}
const control = (card: Locator, name: string): Locator => card.locator(`[data-focus="${name}"]`);
const cells = (card: Locator, row: string): Locator =>
  card.locator('.details tr').filter({ hasText: row }).locator('td');

for (const role of ['admin', 'user', 'viewer'] as const) {
  test(`SRC-1 SRC-6 RATE-1 DAY-1: the card without any option (${role})`, async ({ page }) => {
    const card = await openCard(page, role);
    await expect(card.locator('.verdict')).toContainText('Long burns');
    await expect(card.locator('.verdict')).toContainText(
      'Yesterday: 24 starts for heating, 14 minutes each',
    );
    await expect(card).toContainText('3 burns');
    await expect(card.locator('.now')).toContainText('Burner off');
    await expect(card.locator('.message')).toHaveCount(0);
  });
}

test('PAST-3 A11Y-1: a day is chosen with the keyboard', async ({ page }) => {
  const card = await openCard(page, 'user');
  await control(card, 'days').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(card.locator('.details')).toContainText('Yesterday');
  await expect(cells(card, 'Starts')).toHaveText(['24', '1']);
  await expect(cells(card, 'Burner time')).toHaveText(['5 h 36 min', '10 min']);
  await expect(cells(card, 'Per start')).toHaveText(['14 min', '10 min']);
  await page.keyboard.press('ArrowLeft');
  await expect(card.locator('.details')).toContainText('Short cycling');
  await expect(cells(card, 'Starts')).toHaveText(['48', '1']);
  await expect(control(card, 'days')).toBeFocused();
});

test('PAST-5: a chart shows its data as a table', async ({ page }) => {
  const card = await openCard(page, 'viewer');
  await control(card, 'daysTable').click();
  await expect(card.getByRole('row').filter({ hasText: '48' })).toContainText('4');
  await control(card, 'burnsTable').click();
  await expect(card.getByRole('row').filter({ hasText: 'Hot water' }).first()).toBeVisible();
});

test('PAST-4 COMP-1 COMP-2: weeks, and what a change has changed', async ({ page }) => {
  const card = await openCard(page, 'viewer');
  await control(card, 'range-week').click();
  await expect(card.locator('.details')).toContainText('Starts per day');
  await expect(control(card, 'days')).toHaveAttribute('aria-valuemax', /^[2-9]$/);
  await control(card, 'range-7').click();
  await control(card, 'day-previous').click();
  await control(card, 'day-previous').click();
  await control(card, 'compare-day').click();
  await expect(control(card, 'compare-change')).toHaveAttribute('aria-pressed', 'true');
  // Yesterday had 24 starts of 14 minutes, the day before the chosen one as many as usual.
  const row = (name: string) => card.locator('section').last().locator('tr', { hasText: name });
  await expect(row('Days with data')).toContainText('1 of 1');
  await expect(row('Starts per day')).toContainText('24');
});

test('NOW-1 NOW-2 PERF-4: the burner starts while the card is open', async ({ page }) => {
  const card = await openCard(page, 'user');
  await control(card, 'range-30').focus();
  await gateway.send({ burngas: 'on', curburnpow: 45, curflowtemp: 48.5 });
  await expect(card.locator('.now')).toContainText('Heating');
  await expect(card.locator('.now')).toContainText('Power 45 %');
  await expect(card.locator('.now')).toContainText('Flow 48.5 °C, target 55 °C');
  await expect(card).toContainText('4 burns');
  await expect(control(card, 'range-30')).toBeFocused();
  await gateway.send();
  await gateway.send({ burngas: 'off', curburnpow: 0 });
  await expect(card.locator('.now')).toContainText('Burner off');
});

test('NOW-3: the boiler is not connected', async ({ page }) => {
  const card = await openCard(page, 'user');
  await gateway.connect(false);
  try {
    await expect(card.locator('.message.warn')).toContainText('No connection to the boiler');
    await expect(card.locator('.choice')).toHaveCount(2);
  } finally {
    await gateway.connect(true);
  }
  await expect(card.locator('.message.warn')).toHaveCount(0);
});

test('SRC-1: finds a counter after it was renamed', async ({ page }) => {
  const rename = (from: string, to: string) =>
    ha.command({ type: 'config/entity_registry/update', entity_id: from, new_entity_id: to });
  const id = await gateway.entity('heatstarts');
  await rename(id, 'sensor.my_starts');
  try {
    const card = await openCard(page, 'user');
    await expect(card.locator('.verdict')).toContainText('24 starts for heating');
  } finally {
    await rename('sensor.my_starts', id);
  }
});

test('SRC-9: names a disabled entity', async ({ page }) => {
  const entity_id = await gateway.entity('heatworkmin');
  const disable = (disabled_by: 'user' | null) =>
    ha.command({ type: 'config/entity_registry/update', entity_id, disabled_by });
  await disable('user');
  try {
    const card = await openCard(page, 'admin');
    await expect(card).toContainText('Enable');
  } finally {
    await disable(null);
  }
});

test('SAFE-1 SAFE-3: the card only reads and contacts nobody', async ({ page }) => {
  const calls: string[] = [];
  const foreign: string[] = [];
  page.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      const text = String(payload);
      // Home Assistant's own page logs a command its server does not know. The card sends no commands.
      const ownLog = text.includes('"domain":"system_log"') && text.includes('unknown_command');
      if (text.includes('"call_service"') && !ownLog) calls.push(text);
    }),
  );
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== '127.0.0.1') foreign.push(request.url());
  });
  const card = await openCard(page, 'admin');
  for (const name of [
    'help',
    'burnsTable',
    'daysTable',
    'range-30',
    'day-previous',
    'compare-day',
    'today',
    'range-year',
  ]) {
    await control(card, name).click();
  }
  expect(calls).toEqual([]);
  expect(foreign).toEqual([]);
});

test('I18N-1: works in German', async ({ page }) => {
  const card = await openCard(page, 'viewer', 'de');
  await expect(card.locator('header h2')).toHaveText('Therme');
  await expect(card.locator('.verdict')).toContainText('Gestern: 24 Starts fürs Heizen');
});

/** Axe needs the hosts of all shadow roots around the card. */
const shadowPath = (card: Locator): Promise<[string, string, ...string[]]> =>
  card.evaluate((element) => {
    const path: string[] = [];
    for (let host: Element | undefined = element; host; ) {
      path.unshift(host.localName);
      const root = host.getRootNode();
      host = root instanceof ShadowRoot ? root.host : undefined;
    }
    return path as [string, string, ...string[]];
  });

for (const scheme of ['light', 'dark'] as const) {
  test(`A11Y-2: axe finds no WCAG 2.2 AA violations in the ${scheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const card = await openCard(page, 'admin');
    const check = async () => {
      const { violations } = await new AxeBuilder({ page })
        .include({ fromShadowDom: await shadowPath(card) })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        violations.map(({ id, nodes }) => [id, nodes.length, nodes[0]?.html, nodes[0]?.any]),
      ).toEqual([]);
    };
    await check();
    for (const name of ['help', 'day-previous', 'compare-day', 'burnsTable', 'daysTable']) {
      await control(card, name).click();
    }
    await check();
  });
}

test('DAY-2 CAUSE-1: a cycling phase and its likely cause', async ({ page }) => {
  for (let n = 0; n < 5; n++) {
    await gateway.send({ burngas: 'on', curburnpow: 43, curflowtemp: 55.2 });
    await gateway.send({ burngas: 'off', curburnpow: 0, curflowtemp: 50 });
  }
  // Home Assistant writes its history every few seconds.
  await expect(async () => {
    const card = await openCard(page, 'viewer');
    await expect(card.locator('.phases').first()).toContainText(
      /Flow at its target in \d of \d burns, at 43 % power\./,
      { timeout: 2000 },
    );
    await expect(card.locator('.causes').first()).toContainText('Are enough of them open?');
  }).toPass({ timeout: 40_000 });
});

// Last, because Home Assistant writes the first statistics of its own after up to 5 minutes.
test('NUM-2: the numbers of today are complete up to now', async ({ page }) => {
  test.setTimeout(420_000);
  const id = await gateway.entity('burnstarts');
  const written = async () => {
    const rows = await ha.command<Record<string, unknown[]>>({
      type: 'recorder/statistics_during_period',
      start_time: new Date(Date.now() - 3_600_000).toISOString(),
      statistic_ids: [id],
      period: '5minute',
      types: ['state'],
    });
    return rows[id]?.length ?? 0;
  };
  await expect.poll(written, { timeout: 360_000, intervals: [3000] }).toBeGreaterThan(0);
  const card = await openCard(page, 'user');
  await expect(cells(card, 'Starts')).toHaveText(['0', '0']);
  const later = Object.fromEntries(COUNTERS.map((name) => [name, START[name] + 6]));
  await gateway.send({ ...later, burnstarts: START.burnstarts + 12 });
  await expect(cells(card, 'Starts')).toHaveText(['6', '6']);
});
