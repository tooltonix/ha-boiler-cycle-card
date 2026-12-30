import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { lastDays } from '../../src/model/calendar';

const HOUR = 3_600_000;
const at = (iso: string): number => Date.parse(iso);
const hours = (now: string, zone: string): number[] =>
  lastDays(at(now), 3, zone).map(({ start, end }) => (end - start) / HOUR);

describe('calendar', () => {
  it('NUM-3 uses the time zone of Home Assistant, not that of the browser', () => {
    const [day] = lastDays(at('2026-01-15T23:30:00Z'), 1, 'Europe/Berlin');
    expect(day).toEqual({
      date: '2026-01-16',
      start: at('2026-01-15T23:00:00Z'),
      end: at('2026-01-16T23:00:00Z'),
    });
    expect(lastDays(at('2026-01-15T23:30:00Z'), 1, 'America/New_York')[0]?.date).toBe('2026-01-15');
  });

  it('NUM-3 knows days with 23 and 25 hours', () => {
    expect(hours('2026-03-30T10:00:00Z', 'Europe/Berlin')).toEqual([24, 23, 24]);
    expect(hours('2026-10-26T10:00:00Z', 'Europe/Berlin')).toEqual([24, 25, 24]);
  });

  it('NUM-3 knows clocks that change at midnight', () => {
    // Santiago: midnight does not exist on 6 September 2026, and 23:00 comes twice on 4 April.
    expect(hours('2026-09-07T15:00:00Z', 'America/Santiago')).toEqual([24, 23, 24]);
    expect(hours('2026-04-06T15:00:00Z', 'America/Santiago')).toEqual([25, 24, 24]);
    // Havana: midnight comes twice on 1 November 2026.
    expect(hours('2026-11-02T15:00:00Z', 'America/Havana')).toEqual([24, 25, 24]);
  });

  it('NUM-3 has no holes between days and today at the end', () => {
    const zones = ['UTC', 'Europe/Berlin', 'Asia/Kolkata', 'Pacific/Auckland', 'America/St_Johns'];
    fc.assert(
      fc.property(
        fc.integer({ min: at('2020-01-01T00:00:00Z'), max: at('2030-01-01T00:00:00Z') }),
        fc.constantFrom(...zones, 'America/Santiago', 'America/Havana', 'Africa/Cairo'),
        (now, zone) => {
          const days = lastDays(now, 5, zone);
          const last = days.at(-1);
          expect(last && last.start <= now && now < last.end).toBe(true);
          days.slice(1).forEach((day, index) => {
            expect(day.start).toBe(days[index]?.end);
          });
          expect(new Set(days.map(({ date }) => date)).size).toBe(5);
        },
      ),
    );
  });
});
