/** Every state of the card that a user can see. */
import type { Locator, Page } from '@playwright/test';
import type { Scene } from '../test/fixtures/home';
import { change, type Options, openCard, still } from './card';

interface State {
  scene?: Scene;
  /** While the dashboard is edited. */
  preview?: boolean;
  run?(card: Locator, page: Page): Promise<unknown>;
}

export const control = (card: Locator, name: string): Locator =>
  card.locator(`[data-focus="${name}"]`);
const press = async (card: Locator, name: string, times = 1): Promise<void> => {
  for (let n = 0; n < times; n++) await control(card, name).click();
};

export const STATES = {
  card: {},
  explanation: { run: (card) => press(card, 'help') },
  'another burn': { run: (card) => press(card, 'burn-previous', 3) },
  'burns as a table': { run: (card) => press(card, 'burnsTable') },
  'another day': { run: (card) => press(card, 'day-previous') },
  'day with a gap': { run: (card) => press(card, 'day-previous', 5) },
  '30 days': { run: (card) => press(card, 'range-30') },
  'day without data': {
    run: async (card, page) => {
      await press(card, 'range-30');
      await control(card, 'days').focus();
      for (let n = 0; n < 18; n++) await page.keyboard.press('ArrowLeft');
    },
  },
  'days as a table': {
    run: async (card) => {
      await press(card, 'daysTable');
      await press(card, 'day-previous');
    },
  },
  '30 days as a table': {
    run: async (card) => {
      await press(card, 'daysTable');
      await press(card, 'range-30');
    },
  },
  weeks: { run: (card) => press(card, 'range-week') },
  'months as a table': {
    run: async (card) => {
      await press(card, 'daysTable');
      await press(card, 'range-month');
    },
  },
  'before and after a day': {
    run: async (card) => {
      await press(card, 'day-previous', 4);
      await press(card, 'compare-day');
    },
  },
  'long title': {
    run: (card) =>
      change(card, (element) =>
        element.setConfig({
          title: 'Gasbrennwertheizungsanlage im Hauswirtschaftsraum neben der Kellertreppe',
        }),
      ),
  },
  'no connection': { scene: 'gone' },
  'first hours': { scene: 'first' },
  'no boiler': { scene: 'empty' },
  'loading failed': { scene: 'failed' },
  'disabled entities': { scene: 'disabled' },
  editing: { scene: 'disabled', preview: true },
  'only the burner': { scene: 'flame' },
  'only counters': { scene: 'counters' },
  'several boilers': { scene: 'several' },
  'no statistics': { scene: 'statistics' },
} satisfies Record<string, State>;

export type StateName = keyof typeof STATES;
export const STATE_NAMES = Object.keys(STATES) as StateName[];

/** Opens the card and brings it into a state. */
export async function enter(page: Page, name: StateName, options: Options = {}): Promise<Locator> {
  const { scene = 'normal', preview = false, run }: State = STATES[name];
  const query = `&state=${scene}${preview ? '&preview=1' : ''}`;
  const card = await openCard(page, { ...options, query });
  await run?.(card, page);
  await still(page);
  return card;
}
