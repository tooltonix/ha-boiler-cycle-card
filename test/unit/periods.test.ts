import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { firstWeekday, lastDays } from '../../src/model/calendar';
import { compareAround, compareLast, weatherDiffers } from '../../src/model/compare';
import { averages, periodsOf } from '../../src/model/periods';
import type { Day } from '../../src/model/types';

const NOW = Date.parse('2026-01-15T14:02:00Z');
const none = { all: null, heating: null, dhw: null };

/** The last days with so many starts each. Null: no data. */
const daysWith = (starts: (number | null)[], minutes = 10): Day[] =>
  lastDays(NOW, starts.length, 'UTC').map((day, index) => {
    const count = starts[index] ?? null;
    const today = index === starts.length - 1;
    return {
      ...day,
      starts: { ...none, all: count },
      minutes: { ...none, all: count === null ? null : count * minutes },
      complete: count !== null,
      today,
    };
  });

describe('weeks, months and years', () => {
  it('PAST-4 begins them on the right day', () => {
    const days = daysWith(Array.from({ length: 400 }, () => 1));
    const dates = (unit: 'week' | 'month' | 'year', first = 1) =>
      periodsOf(days, unit, first).map(({ date }) => date);
    // January 15, 2026 is a Thursday.
    expect(dates('week').at(-1)).toBe('2026-01-12');
    expect(dates('week', 0).at(-1)).toBe('2026-01-11');
    expect(dates('week', 6).at(-1)).toBe('2026-01-10');
    expect(dates('month').slice(-2)).toEqual(['2025-12-01', '2026-01-01']);
    expect(dates('year')).toEqual(['2024-01-01', '2025-01-01', '2026-01-01']);
  });

  it('PAST-4 averages only finished days with data', () => {
    const [week] = periodsOf(daysWith([10, null, 20, 99]), 'week', 1).slice(-1);
    expect(week).toMatchObject({ counted: 2, finished: 3, today: true, complete: true });
    expect(week?.starts.all).toBe(129);
    expect(week?.perDay.all).toBe(15);
    expect(averages(daysWith([null, null]), 'starts')).toEqual(none);
  });

  it('PAST-4 a week that begins today is not a week without data', () => {
    const [week] = periodsOf(daysWith([5]), 'week', 4);
    expect(week).toMatchObject({ counted: 0, finished: 0, complete: true });
  });

  it('PAST-4 loses no day and no start', () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat(60), { minLength: 1, maxLength: 800 }),
        fc.constantFrom('week' as const, 'month' as const, 'year' as const),
        fc.nat(6),
        (starts, unit, first) => {
          const days = daysWith(starts);
          const periods = periodsOf(days, unit, first);
          const sum = periods.reduce((all, period) => all + (period.starts.all ?? 0), 0);
          expect(sum).toBe(starts.reduce((all, one) => all + one, 0));
          expect(periods[0]?.start).toBe(days[0]?.start);
          periods.slice(1).forEach((period, index) => {
            expect(period.start).toBe(periods[index]?.end);
          });
        },
      ),
      { numRuns: 60 },
    );
  });

  it('PAST-4 knows the first day of the week', () => {
    expect(firstWeekday('monday', 'en')).toBe(1);
    expect(firstWeekday('sunday', 'de')).toBe(0);
    expect(firstWeekday('language', 'de-DE')).toBe(1);
    expect(firstWeekday(undefined, 'en-US')).toBe(0);
  });
});

describe('comparison', () => {
  const none = { outdoor: new Map<string, number>() };

  it('COMP-1 compares the last days with as many before, without today', () => {
    const result = compareLast(daysWith([99, 10, 20, 30, 40, 5]), 2, none);
    expect(result).toMatchObject({ length: 2, scope: 'all' });
    expect(result?.before).toMatchObject({ startsPerDay: 15, minutesPerStart: 10 });
    expect(result?.after).toMatchObject({ startsPerDay: 35, burnerPerDay: 350 });
    expect(compareLast(daysWith([10, 20, 30, 5]), 2, none)).toBeNull();
  });

  it('COMP-2 leaves out the day of the change and keeps both sides equally long', () => {
    const days = daysWith([1, 2, 3, 99, 5, 6, 77]);
    const result = compareAround(days, days[3]?.date ?? '', none);
    expect(result).toMatchObject({ length: 2 });
    expect(result?.before).toMatchObject({ startsPerDay: 2.5 });
    expect(result?.after).toMatchObject({ startsPerDay: 5.5 });
    // Nothing after it yet, or nothing before it.
    expect(compareAround(days, days[6]?.date ?? '', none)).toBeNull();
    expect(compareAround(days, '2020-01-01', none)).toBeNull();
  });

  it('COMP-4 counts only days with data', () => {
    const result = compareLast(daysWith([10, null, 20, 30, 0]), 2, none);
    expect(result?.before).toMatchObject({ counted: 1, startsPerDay: 10 });
    expect(compareLast(daysWith([null, null, 20, 30, 0]), 2, none)).toBeNull();
    // Days without a single start have no minutes per start.
    expect(compareLast(daysWith([0, 0, 20, 30, 0]), 2, none)?.before.minutesPerStart).toBeNull();
  });

  it('COMP-3 warns only if the weather differs a lot', () => {
    const days = daysWith([10, 10, 10, 10, 0]);
    const warm = (...values: number[]) =>
      compareLast(days, 2, {
        outdoor: new Map(values.map((value, index) => [days[index]?.date ?? '', value])),
      });
    const differs = (unit: string, ...values: number[]) => {
      const result = warm(...values);
      return result && weatherDiffers(result, unit);
    };
    expect(differs('°C', 8, 8, 4, 4)).toBe(true);
    expect(differs('°C', 8, 8, 5, 5)).toBe(false);
    expect(differs('°F', 48, 48, 43, 43)).toBe(false);
    // One day has no value, so there is no fair average.
    expect(warm(8, 8, 4)?.after.outdoor).toBeNull();
    expect(differs('°C', 8, 8, 4)).toBe(false);
  });
});
