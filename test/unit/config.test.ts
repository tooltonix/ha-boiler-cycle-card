import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../src/config';
import { configForm } from '../../src/editor';
import de from '../../src/i18n/de.json';
import en from '../../src/i18n/en.json';
import { DEFAULT_THRESHOLDS } from '../../src/model/types';
import { ROLES } from '../../src/sources/source';

describe('configuration', () => {
  it('USE-4 needs no option', () => {
    expect(parseConfig({ type: 'custom:boiler-cycle-card' })).toEqual({
      range: 7,
      entities: {},
      thresholds: DEFAULT_THRESHOLDS,
    });
  });

  it('takes all options', () => {
    const options = {
      title: 'Cellar',
      device: 'abc',
      language: 'de',
      range: 30 as const,
      change: '2026-01-11',
      entities: { starts: 'sensor.a', burner: 'binary_sensor.b' },
      thresholds: { long_burn: 12, short_burn: 4.5, short_pause: 8 },
    };
    expect(parseConfig(options)).toEqual(options);
  });

  it('accepts what the form sends for an empty field, and a range as text', () => {
    const config = parseConfig({
      title: '',
      device: null,
      range: '30',
      entities: { starts: '', burner: null },
      thresholds: { long_burn: null },
    });
    expect(config).toEqual({ range: 30, entities: {}, thresholds: DEFAULT_THRESHOLDS });
  });

  it.each([
    [null, en.config_mapping],
    [{ entities: [] }, 'entities'],
    [{ thresholds: 'x' }, 'thresholds'],
    [{ title: 5 }, 'title'],
    [{ range: 14 }, 'range'],
    [{ entities: { starts: 5 } }, 'entities.starts'],
    // Belongs to a later version.
    [{ entities: { gas: 'sensor.gas' } }, 'entities.gas'],
    [{ thresholds: { long_burn: 0 } }, 'thresholds.long_burn'],
    [{ thresholds: { short_pause: 'long' } }, 'thresholds.short_pause'],
    [{ thresholds: { short_burn: 10 } }, 'thresholds.short_burn'],
  ])('explains what is wrong with %j', (config, text) => {
    expect(() => parseConfig(config)).toThrow(text);
  });

  it('COMP-2 understands a date however YAML delivers it', () => {
    const read = (change: unknown) => parseConfig({ change }).change;
    expect(read(new Date('2026-01-11T00:00:00Z'))).toBe('2026-01-11');
    expect(read('2026-01-11T00:00:00.000Z')).toBe('2026-01-11');
    expect(read('')).toBeUndefined();
    for (const wrong of ['11.1.2026', '2026-02-30', 'soon', 5, new Date(Number.NaN)]) {
      expect(() => read(wrong)).toThrow('change');
    }
  });

  it('I18N-1 explains it in the language of the card', () => {
    expect(() => parseConfig({ language: 'de', range: 1 })).toThrow(
      de.config_range.replace('{option}', 'range'),
    );
  });
});

describe('visual editor', () => {
  const { schema, computeLabel } = configForm('en');
  type Field = { name: string; schema?: Field[] };
  const flat = (fields: Field[]): Field[] =>
    fields.flatMap((field) => [field, ...flat(field.schema ?? [])]);
  const fields = flat(schema as Field[]);

  it('SRC-3 has every option, each with a label', () => {
    const names = fields.map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining([...ROLES, 'range', 'device', 'title']));
    expect(names).toEqual(expect.arrayContaining(Object.keys(DEFAULT_THRESHOLDS)));
    for (const field of fields) {
      expect(Object.values(en)).toContain(computeLabel(field));
      expect(Object.values(de)).toContain(configForm('de').computeLabel(field));
    }
  });
});
