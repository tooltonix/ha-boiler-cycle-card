import { type Key, localizer } from './i18n';
import { DEFAULT_THRESHOLDS, type Thresholds } from './model/types';
import { isMapping, numberWithin, text } from './shared/config';
import { ROLES, type Role } from './sources/source';

export const RANGES = [7, 30] as const;
export type Range = (typeof RANGES)[number];

export interface CardConfig {
  title?: string;
  device?: string;
  language?: string;
  range: Range;
  entities: Partial<Record<Role, string>>;
  thresholds: Thresholds;
}

/** Errors use the language of the page, because Home Assistant shows them in place of the card. */
export const pageLanguage = (): string =>
  (typeof document === 'undefined' ? '' : document.documentElement.lang) || 'en';

export function parseConfig(input: unknown): CardConfig {
  const raw = isMapping(input) ? input : {};
  const { t } = localizer(typeof raw.language === 'string' ? raw.language : pageLanguage());
  const fail = (reason: Key, option = ''): never => {
    throw new Error(`boiler-cycle-card: ${t(reason, { option })}`);
  };
  if (!isMapping(input)) fail('config_mapping');
  const group = (option: 'entities' | 'thresholds'): Record<string, unknown> => {
    const value = raw[option] ?? {};
    return isMapping(value) ? value : fail('config_group', option);
  };

  const entities: CardConfig['entities'] = {};
  for (const [name, value] of Object.entries(group('entities'))) {
    const option = `entities.${name}`;
    const role = ROLES.find((known) => known === name) ?? fail('config_entity', option);
    const id = text(value, () => fail('config_text', option));
    if (id !== undefined) entities[role] = id;
  }

  const limits = group('thresholds');
  const minutes = (name: keyof Thresholds): number =>
    numberWithin(
      limits[name],
      DEFAULT_THRESHOLDS[name],
      (value) => value > 0,
      () => fail('config_positive', `thresholds.${name}`),
    );
  const thresholds: Thresholds = {
    long_burn: minutes('long_burn'),
    short_burn: minutes('short_burn'),
    short_pause: minutes('short_pause'),
  };
  if (thresholds.short_burn >= thresholds.long_burn) fail('config_order');

  const range = numberWithin(
    // The dropdown of the visual editor knows only text.
    typeof raw.range === 'string' && raw.range ? Number(raw.range) : raw.range,
    7,
    (value) => RANGES.some((known) => known === value),
    () => fail('config_range', 'range'),
  ) as Range;
  const config: CardConfig = { range, entities, thresholds };
  for (const option of ['title', 'device', 'language'] as const) {
    const value = text(raw[option], () => fail('config_text', option));
    if (value !== undefined) config[option] = value;
  }
  return config;
}
