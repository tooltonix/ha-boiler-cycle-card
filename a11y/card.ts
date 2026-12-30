/** The demo card in a browser, with the colours of Home Assistant. */
import type { Locator, Page } from '@playwright/test';
import type { HomeAssistant } from '../src/ha/types';

/**
 * The default colours of Home Assistant 2026.12, an invented theme that changes all of them, and one
 * with translucent cards, as in "glass" themes.
 */
export const THEMES = {
  light: {
    'primary-color': '#009ac7',
    'primary-background-color': '#fafafa',
    'card-background-color': '#ffffff',
    'primary-text-color': '#141414',
    'secondary-text-color': '#5e5e5e',
    'divider-color': 'rgba(0,0,0,.12)',
    'success-color': '#43a047',
    'warning-color': '#ffa600',
    'error-color': '#db4437',
    'deep-orange-color': '#ff6f22',
    'blue-color': '#2196f3',
  },
  dark: {
    'primary-color': '#009ac7',
    'primary-background-color': '#111111',
    'card-background-color': '#1c1c1c',
    'primary-text-color': '#e1e1e1',
    'secondary-text-color': '#9b9b9b',
    'divider-color': 'rgba(225,225,225,.12)',
    'success-color': '#43a047',
    'warning-color': '#ffa600',
    'error-color': '#db4437',
    'deep-orange-color': '#ff6f22',
    'blue-color': '#2196f3',
  },
  custom: {
    'primary-color': '#8839ef',
    'primary-background-color': '#e6dfcf',
    'card-background-color': '#f5efe0',
    'primary-text-color': '#3b2f4a',
    'secondary-text-color': '#5d5170',
    'divider-color': '#cfc4ae',
    'success-color': '#2f8f3a',
    'warning-color': '#cf8a1b',
    'error-color': '#c4204a',
    'deep-orange-color': '#d9480f',
    'blue-color': '#1e66f5',
  },
  glass: {
    'primary-color': '#7ab8ff',
    'primary-background-color': '#16213a',
    'card-background-color': 'rgba(255,255,255,.08)',
    'primary-text-color': '#ffffff',
    'secondary-text-color': '#c3cbdb',
    'divider-color': 'rgba(255,255,255,.2)',
    'success-color': '#5fcf72',
    'warning-color': '#ffb84d',
    'error-color': '#ff8a8a',
    'deep-orange-color': '#ff8a50',
    'blue-color': '#64b5f6',
  },
} as const;
export type Theme = keyof typeof THEMES;
const isDark = (theme: Theme): boolean => theme === 'dark' || theme === 'glass';
export type Language = 'en' | 'de';

export const NOW = new Date('2026-01-15T14:00:00Z');

export interface TestCard extends HTMLElement {
  hass: HomeAssistant;
  updateComplete: Promise<unknown>;
  setConfig(config: Record<string, unknown>): void;
}

export interface Options {
  theme?: Theme;
  language?: Language;
  /** Extra parameters of the demo page. */
  query?: string;
}

export async function openCard(page: Page, options: Options = {}): Promise<Locator> {
  const { theme = 'light', language = 'en', query = '' } = options;
  await page.clock.install({ time: NOW });
  const base = isDark(theme) ? 'dark' : 'light';
  await page.goto(`/?bar=0&theme=${base}&lang=${language}${query}`);
  await setTheme(page, theme);
  const card = page.locator('boiler-cycle-card');
  // What comes when everything has been loaded, or has failed.
  await card.locator('.plot, .verdict.none strong, .message.warn').first().waitFor();
  return card;
}

export const setTheme = (page: Page, theme: Theme): Promise<void> =>
  page.evaluate(
    ([colours, dark]) => {
      const { style } = document.documentElement;
      for (const [name, value] of Object.entries(colours)) style.setProperty(`--${name}`, value);
      style.colorScheme = dark ? 'dark' : 'light';
    },
    [THEMES[theme], isDark(theme)] as const,
  );

/** Runs code in the page that changes the fake Home Assistant or the configuration. */
export async function change<T>(
  card: Locator,
  how: (card: TestCard, value: T) => void,
  value?: T,
): Promise<void> {
  const handle = await card.elementHandle();
  await handle?.evaluate(how as unknown as (card: Node, value: unknown) => void, value);
  await card.evaluate((element) => (element as TestCard).updateComplete);
}

export type States = Record<
  string,
  { state: string; attributes: Record<string, unknown>; last_changed?: string }
>;
export const setStates = (card: Locator, states: States): Promise<void> =>
  change(
    card,
    (element, states) => {
      element.hass = { ...element.hass, states: { ...element.hass.states, ...states } };
    },
    states,
  );

/** Waits until the card has reacted to a new size or text size. */
export const still = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const card = document.querySelector('boiler-cycle-card') as TestCard | null;
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    for (let n = 0; n < 2; n++) {
      await frame();
      await frame();
      await card?.updateComplete;
    }
  });
