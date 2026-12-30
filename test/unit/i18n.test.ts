import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatLength, formatMinutes, localizer } from '../../src/i18n';
import de from '../../src/i18n/de.json';
import en from '../../src/i18n/en.json';

const placeholders = (table: Record<string, string>): string[] =>
  Object.entries(table).map(([name, text]) => `${name}: ${text.match(/\{\w+\}/g)?.sort() ?? ''}`);
const code = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.ts'))
  .map((name) => readFileSync(`src/${name}`, 'utf8'))
  .join('\n');

describe('languages', () => {
  it('I18N-1 has the same texts and placeholders in English and German', () => {
    expect(placeholders(de).sort()).toEqual(placeholders(en).sort());
  });

  it('has no text that nobody sees', () => {
    const unused = Object.keys(en).filter((name) => {
      const base = name.replace(/_(one|other)$/, '');
      // Built from a part and a value: `level_${level}`.
      return !code.includes(`'${base}'`) && !/^(level|reason|role|editor|unit|step)_/.test(name);
    });
    expect(unused).toEqual([]);
  });

  it('I18N-1 falls back to English', () => {
    expect(localizer('de-CH').t('title')).toBe('Therme');
    expect(localizer('fr').t('title')).toBe('Boiler');
    expect(localizer('fr').language).toBe('en');
    expect(localizer('not a language').locale).toBe('en');
  });

  it('writes lists and days in words', () => {
    expect(localizer('de').list(['a', 'b', 'c'])).toBe('a, b und c');
    const options = { weekday: 'long' } as const;
    const at = Date.parse('2026-01-15T12:00:00Z');
    expect(localizer('en', { timeZone: 'UTC' }).date(at, options)).toBe('Thursday');
  });

  it('chooses singular and plural', () => {
    expect(localizer('en').plural('burns', 1)).toBe('1 burn');
    expect(localizer('de').plural('burns', 1200)).toBe('1.200 Starts');
  });

  it('I18N-2 NUM-3 writes a time as set in the profile, in the time zone of Home Assistant', () => {
    const at = Date.parse('2026-05-04T15:30:00Z');
    const time = (language: string, timeFormat?: string, timeZone = 'UTC') =>
      localizer(language, { timeFormat, timeZone }).time(at);
    expect(time('en', '24')).toBe('15:30');
    expect(time('en')).toMatch(/^3:30\sPM$/);
    expect(time('de', '12')).toMatch(/^3:30/);
    expect(time('de')).toBe('15:30');
    expect(time('de', undefined, 'Europe/Berlin')).toBe('17:30');
    expect(localizer('de', { timeZone: 'UTC' }).dateTime(at)).toContain('4. Mai');
  });
});

describe('values', () => {
  const [english, german] = [localizer('en'), localizer('de')];

  it.each([
    [0, '0 min'],
    [0.3, 'under 1 min'],
    [14.4, '14 min'],
    [59.6, '1 h 0 min'],
    [134, '2 h 14 min'],
  ])('I18N-3 writes %s minutes as %s', (minutes, text) => {
    expect(formatLength(english, minutes)).toBe(text);
  });

  it('never rounds up to a limit', () => {
    expect(formatMinutes(english, 9.98)).toBe('9.9');
    expect(formatMinutes(german, 4.99)).toBe('4,9');
    expect(formatMinutes(english, 14.9)).toBe('14');
  });
});

/** Texts on buttons. */
const LABELS =
  /^(explain|as_table|as_chart|back_today|range|previous_day|next_day|previous_burn|next_burn)$/;

describe.each([
  ['en', en],
  ['de', de],
])('texts in %s', (_language, table) => {
  const texts = Object.entries(table);

  it('USE-7 keeps sentences within 20 words', () => {
    const long = texts
      .flatMap(([, text]) => text.split(/(?<=[.!?:])\s+/))
      .filter((sentence) => sentence.split(/\s+/).length > 20);
    expect(long).toEqual([]);
  });

  it('USE-7 keeps labels of controls within 30 characters', () => {
    const labels = texts.filter(([name]) => LABELS.test(name));
    expect(labels).toHaveLength(9);
    expect(labels.filter(([, text]) => text.length > 30)).toEqual([]);
  });

  it('RATE-5 promises nothing', () => {
    expect(
      texts.filter(([, text]) => /guarantee|garantie|\bsav(e|ing)\b|\bspar/i.test(text)),
    ).toEqual([]);
  });
});
