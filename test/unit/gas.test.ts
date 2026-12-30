import { describe, expect, it } from 'vitest';
import { lastDays } from '../../src/model/calendar';
import { type Counter, daysFromCounters } from '../../src/model/days';
import { degreeDays, gasOf } from '../../src/model/gas';
import type { Day } from '../../src/model/types';

const NOW = Date.parse('2026-01-15T14:00:00Z');
const none = { all: null, heating: null, dhw: null };

/** Days with gas and the average temperature outside. The last one is today. */
function make(...days: { gas?: number; outdoor?: number; complete?: boolean }[]) {
  const outdoor = new Map<string, number>();
  const list = lastDays(NOW, days.length, 'UTC').map((day, index): Day => {
    const { gas, outdoor: mean, complete = true } = days[index] ?? {};
    if (mean !== undefined) outdoor.set(day.date, mean);
    const today = index === days.length - 1;
    return { ...day, starts: none, minutes: none, complete, today, ...(gas ? { gas } : {}) };
  });
  return { list, outdoor };
}
const read = (...days: Parameters<typeof make>) => {
  const { list, outdoor } = make(...days);
  return gasOf(list, outdoor, '°C');
};

describe('gas', () => {
  it('GAS-2 counts degree days like G20/15', () => {
    expect(degreeDays(5, '°C')).toBe(15);
    expect(degreeDays(-10, undefined)).toBe(30);
    expect(degreeDays(14.9, '°C')).toBeCloseTo(5.1);
    expect(degreeDays(15, '°C')).toBe(0);
    expect(degreeDays(50, '°F')).toBe(18);
    expect(degreeDays(59, '°F')).toBe(0);
  });

  it('GAS-1 adds up all days, but averages only finished ones', () => {
    expect(read({ gas: 6 }, { gas: 4 }, { gas: 3, complete: false }, { gas: 1 })).toEqual({
      total: 14,
      perDay: 5,
      perDegreeDay: null,
    });
    expect(read({}, {})).toBeNull();
    expect(read({ gas: 1 })).toEqual({ total: 1, perDay: null, perDegreeDay: null });
  });

  it('GAS-2 divides the sums, and leaves out warm days and days without a temperature', () => {
    const use = read(
      { gas: 6, outdoor: 0 },
      { gas: 3, outdoor: 10 },
      { gas: 1, outdoor: 18 },
      { gas: 9 },
      { gas: 9, outdoor: 5 },
    );
    expect(use?.perDegreeDay).toBeCloseTo(9 / 30);
    expect(use?.perDay).toBeCloseTo(19 / 4);
  });

  it('GAS-1 NUM-2 today has gas up to now', () => {
    const days = lastDays(NOW, 2, 'UTC');
    const [yesterday, today] = days as [Day, Day];
    const gas: Counter = {
      days: [{ start: yesterday.start, change: 7.5, state: 100 }],
      recent: [{ start: today.start, change: 2, state: 102 }],
      now: 102.4,
    };
    const input = { days, now: NOW, starts: {}, minutes: {}, hours: [] };
    const read = daysFromCounters({ ...input, gas }).map((day) => day.gas);
    expect(read[0]).toBe(7.5);
    expect(read[1]).toBeCloseTo(2.4);
    expect(daysFromCounters(input).every((day) => !('gas' in day))).toBe(true);
  });
});
