/** A fake Home Assistant with an invented boiler, for development and screenshots. */
import '../src/boiler-cycle-card';
import './icons';
import type { HomeAssistant } from '../src/ha/types';
import { createHome, GAS, OUTDOOR, SCENES, type Scene } from '../test/fixtures/home';

const params = new URLSearchParams(location.search);
const language = params.get('lang') ?? 'en';
document.documentElement.dataset.theme = params.get('theme') ?? 'light';
document.documentElement.lang = language;

const now = Date.now();
const wanted = params.get('state') ?? 'normal';
const scene = (wanted in SCENES ? wanted : 'normal') as Scene;
const { hass } = createHome({
  now,
  language,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  days: 400,
  gas: true,
  // It gets colder, and every few days a bit warmer again.
  outdoor: (back) => Math.round((5 + back / 12 + 2 * Math.sin(back)) * 10) / 10,
  ...SCENES[scene](now),
});

const card = document.createElement('boiler-cycle-card') as HTMLElement & {
  hass: HomeAssistant;
  preview: boolean;
  setConfig(config: unknown): void;
};
card.setConfig({ type: 'custom:boiler-cycle-card', entities: { outdoor: OUTDOOR, gas: GAS } });
card.hass = hass;
card.preview = params.get('preview') === '1';
const frame = document.getElementById('frame') as HTMLElement;
const width = Number(params.get('width'));
if (width > 0) frame.style.maxWidth = `${width}px`;
frame.append(card);
