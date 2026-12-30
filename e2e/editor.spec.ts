import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import de from '../src/i18n/de.json' with { type: 'json' };
import en from '../src/i18n/en.json' with { type: 'json' };
import { HomeAssistant, open } from './home-assistant';

const ERROR = { en: 'must be below', de: 'muss unter' };
const NAMES = { en, de };
/** Every option has a field. */
const LABELS = Object.keys(en).filter(
  (name) => /^(editor|role)_/.test(name) && !/_(entities|thresholds|help)$/.test(name),
) as (keyof typeof en)[];

let ha: HomeAssistant;
test.beforeAll(({ baseURL }) => {
  ha = new HomeAssistant(baseURL as string);
});
const save = (cards: unknown[]) =>
  ha.command({
    type: 'lovelace/config/save',
    url_path: 'boiler-editor',
    config: { views: [{ title: 'Boiler', type: 'masonry', cards }] },
  });
const saved = async (): Promise<unknown[] | undefined> => {
  const config = await ha.command<{ views: { cards: unknown[] }[] }>({
    type: 'lovelace/config',
    url_path: 'boiler-editor',
  });
  return config.views[0]?.cards;
};
test.afterAll(() => save([]));

/** The form of the card in the editor of Home Assistant. */
async function openEditor(page: Page, language: string): Promise<Locator> {
  await save([{ type: 'custom:boiler-cycle-card' }]);
  await open(page, 'admin', '/boiler-editor?edit=1', language);
  // Before the script of the card has arrived, Home Assistant opens the dialog without a form.
  await expect(page.locator('boiler-cycle-card header h2').first()).toBeVisible();
  await page.locator('hui-card-options').getByRole('button').first().click();
  const form = page.locator('hui-dialog-edit-card ha-form').first();
  await expect(form.getByRole('spinbutton').last()).toBeVisible();
  return form;
}

test('LAY-1 SRC-4: the card can be added and configured in the visual editor', async ({ page }) => {
  await save([]);
  await open(page, 'admin', '/boiler-editor?edit=1');
  await page.getByRole('button', { name: 'Add card' }).first().click();
  await page.getByText('By card', { exact: true }).click();
  await page.getByRole('textbox').first().fill('Boiler Cycle');
  // From 2026.12 a button covers the text. A forced click hits whatever is on top.
  await page.getByText('Boiler Cycle Card', { exact: true }).first().click({ force: true });

  const dialog = page.locator('hui-dialog-edit-card');
  const preview = dialog.locator('boiler-cycle-card');
  await expect(preview.locator('.choice').first()).toBeVisible();
  // What was found, only while editing.
  await expect(preview.locator('dl')).toContainText('burner_starts');
  await dialog.getByRole('textbox', { name: 'Title' }).fill('My boiler');
  await expect(preview.locator('header h2')).toHaveText('My boiler');

  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('dialog')).toBeHidden();
  expect(await saved()).toEqual([{ type: 'custom:boiler-cycle-card', title: 'My boiler' }]);
});

for (const language of ['en', 'de'] as const) {
  test(`A11Y-5 A11Y-20 A11Y-22: the visual editor is accessible (${language})`, async ({
    page,
  }) => {
    const form = await openEditor(page, language);
    expect(LABELS).toHaveLength(21);
    for (const label of LABELS) {
      // The field for the device shows its name only in the line below it.
      const seen = label === 'editor_device' ? 'editor_device_help' : label;
      const name = NAMES[language][seen];
      const shown = form.getByText(name, { exact: true }).filter({ visible: true });
      await expect(shown.first(), name).toBeVisible();
    }
    // Light only. In the dark theme, the labels in the fields of Home Assistant have 4.34:1, which a
    // card cannot change: docs/accessibility.md, known gaps.
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const { violations } = await new AxeBuilder({ page })
        .include({
          fromShadowDom: [
            'home-assistant',
            'hui-dialog-edit-card',
            'hui-card-element-editor',
            'hui-form-editor',
            'ha-form',
          ],
        })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html, nodes[0]?.any])).toEqual([]);
    }
  });

  test(`A11Y-1 I18N-1: a wrong value is explained while typing (${language})`, async ({ page }) => {
    const form = await openEditor(page, language);
    const field = (label: keyof typeof en) =>
      form.getByRole('spinbutton', { name: NAMES[language][label] });
    await field('editor_long_burn').focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('4');
    await page.keyboard.press('Tab');
    const dialog = page.locator('hui-dialog-edit-card');
    await expect(dialog).toContainText(ERROR[language]);
    await expect(field('editor_short_burn')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('3');
    await expect(dialog).not.toContainText(ERROR[language]);
  });
}

test('SRC-3: an entity chosen by hand wins', async ({ page }) => {
  const entities = { starts: 'sensor.does_not_exist' };
  await save([{ type: 'custom:boiler-cycle-card', entities }]);
  await open(page, 'admin', '/boiler-editor?edit=1');
  await expect(page.locator('boiler-cycle-card dl')).toContainText('sensor.does_not_exist');
});
