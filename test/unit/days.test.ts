import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readBurns } from '../../src/model/burns';
import { lastDays } from '../../src/model/calendar';
import {
  type Counter,
  type DayInput,
  daysFromBurns,
  daysFromCounters,
  missedStarts,
  perStart,
  rise,
} from '../../src/model/days';
import { headline, levelOf, rateDay } from '../../src/model/rating';
import { type CalendarDay, type Day, DEFAULT_THRESHOLDS, MINUTE } from '../../src/model/types';

const HOUR = 60 * MINUTE;
const NOW = Date.parse('2026-01-15T14:02:00Z');
const DAYS = lastDays(NOW, 3, 'UTC');
const [BEFORE, YESTERDAY, TODAY] = DAYS as [CalendarDay, CalendarDay, CalendarDay];
const hoursOf = (from: number, to: number): number[] =>
  Array.from({ length: Math.floor((to - from) / HOUR) }, (_, index) => from + index * HOUR);
const ALL_HOURS = hoursOf(BEFORE.start - 24 * HOUR, NOW - HOUR);

/** A counter with a change for each of the two days before, one row for today, and a value now. */
const counter = (
  before: number | null,
  yesterday: number | null,
  today = 0,
  rest = 0,
): Counter => ({
  days: [
    { start: BEFORE.start, change: before, state: null },
    { start: YESTERDAY.start, change: yesterday, state: null },
    { start: TODAY.start, change: 999, state: null },
  ],
  recent: [
    { start: TODAY.start - 5 * MINUTE, change: 50, state: 1000 },
    { start: NOW - 7 * MINUTE, change: today, state: 1000 + today },
  ],
  now: 1000 + today + rest,
});
const read = (input: Partial<DayInput>): [Day, Day, Day] =>
  daysFromCounters({
    days: DAYS,
    now: NOW,
    starts: {},
    minutes: {},
    hours: ALL_HOURS,
    ...input,
  }) as [Day, Day, Day];

describe('days from counters', () => {
  it('NUM-1 takes starts and minutes from the counters', () => {
    const days = read({ starts: { all: counter(20, 30) }, minutes: { all: counter(200, 90) } });
    expect(days.map(({ starts }) => starts.all)).toEqual([20, 30, 0]);
    expect(days.map((day) => perStart(day, 'all'))).toEqual([10, 3, null]);
    expect(days.map(({ today }) => today)).toEqual([false, false, true]);
    expect(days.every(({ complete }) => complete)).toBe(true);
  });

  it('NUM-2 has today complete up to now', () => {
    const today = (all: Counter) => read({ starts: { all } })[2].starts.all;
    expect(today(counter(1, 1, 7, 2))).toBe(9);
    // The statistics of today can be missing, for example shortly after midnight.
    const recent = [{ start: TODAY.start - HOUR, change: 5, state: 40 }];
    expect(today({ days: [], recent, now: 43 })).toBe(3);
    expect(today({ ...counter(1, 1, 7), now: null })).toBe(7);
  });

  it('NUM-4 handles a counter that starts again or falls a little', () => {
    expect([rise(10, 12), rise(500, 3), rise(500, 499)]).toEqual([2, 3, 0]);
    expect(read({ starts: { all: counter(-1, 5) } })[0].starts.all).toBeNull();
    fc.assert(
      fc.property(fc.nat(), fc.nat(), (a, b) => {
        expect(rise(a, b)).toBeGreaterThanOrEqual(0);
        expect(rise(a, b)).toBeLessThanOrEqual(b);
      }),
    );
  });

  it('NUM-5 says nothing about a day without data', () => {
    const [day] = read({ starts: { all: counter(null, 3) } });
    expect(day).toMatchObject({ starts: { all: null }, complete: false });
    expect(rateDay(day, DEFAULT_THRESHOLDS)).toMatchObject({ level: null, reason: 'no_data' });
  });

  it('NUM-5 marks a day with a gap, and the first day of a record, as incomplete', () => {
    const starts = { all: counter(20, 20, 20) };
    const complete = (hours: number[]) => read({ starts, hours }).map((day) => day.complete);
    const without = (hour: number) => ALL_HOURS.filter((at) => at !== hour);
    expect(complete(without(YESTERDAY.start + 5 * HOUR))).toEqual([true, false, true]);
    expect(complete(without(TODAY.start + HOUR))).toEqual([true, true, false]);
    expect(complete(hoursOf(BEFORE.start, NOW))).toEqual([false, true, true]);
    expect(complete([])).toEqual([false, false, false]);
  });

  it('NUM-5 accepts the full hours of UTC in zones with half hours', () => {
    const days = lastDays(NOW, 3, 'Asia/Kolkata');
    const hours = hoursOf(BEFORE.start - 48 * HOUR, NOW);
    const all = {
      days: days.map(({ start }) => ({ start, change: 9, state: 9 })),
      recent: [],
      now: null,
    };
    const result = read({ days, hours, starts: { all } });
    expect(result.slice(0, 2).map(({ complete }) => complete)).toEqual([true, true]);
  });

  it('NUM-7 works out the third number from two', () => {
    const [all, dhw, heating] = [counter(20, 9), counter(3, 10), counter(17, 1)];
    expect(read({ starts: { all, dhw } })[0].starts).toEqual({ all: 20, heating: 17, dhw: 3 });
    expect(read({ starts: { all, heating } })[0].starts.dhw).toBe(3);
    expect(read({ starts: { heating, dhw } })[0].starts.all).toBe(20);
    // More hot water than starts: one of them is wrong.
    expect(read({ starts: { all, dhw } })[1].starts.heating).toBeNull();
    expect(read({ starts: { all } })[0].starts).toEqual({ all: 20, heating: null, dhw: null });
  });
});

describe('days from burns', () => {
  const on = (at: number, length: number) => [
    { at, on: true },
    { at: at + length * MINUTE, on: false },
  ];
  const off = { at: BEFORE.start, on: false };
  const burner = [off, ...on(YESTERDAY.start + HOUR, 4), ...on(YESTERDAY.start + 3 * HOUR, 20)];
  const record = readBurns(burner, [], { start: BEFORE.start + HOUR, end: NOW });

  it('SRC-5 counts burns without a counter, as far as the history goes', () => {
    const days = daysFromBurns(DAYS, record);
    expect(days.map(({ starts }) => starts.all)).toEqual([null, 2, 0]);
    expect(days[1]).toMatchObject({ complete: true, minutes: { all: 24, heating: 24, dhw: 0 } });
    expect(days.map(({ today }) => today)).toEqual([false, false, true]);
  });

  it('SRC-5 marks a day with a gap as incomplete', () => {
    const gap = [...burner, { at: YESTERDAY.start + 9 * HOUR, on: null }];
    const days = daysFromBurns(DAYS, readBurns(gap, [], { start: BEFORE.start, end: NOW }));
    expect(days.map(({ complete }) => complete)).toEqual([true, false, false]);
  });

  it('NUM-8 says how many starts were too short to be recorded', () => {
    const days = read({ starts: { all: counter(20, 5, 2) } });
    expect(days.map((day) => missedStarts(day, record))).toEqual([null, 3, 2]);
    expect(missedStarts(read({ starts: { all: counter(20, 1) } })[1], record)).toBe(0);
    const gone = readBurns([...burner, { at: NOW - HOUR, on: null }], [], record);
    expect(missedStarts(days[2], gone)).toBeNull();
  });
});

describe('rating', () => {
  const limits = DEFAULT_THRESHOLDS;
  type Pair = [starts: number, minutes: number];
  const rated = (yesterday: Pair, today: Pair) =>
    headline(
      read({
        starts: { heating: counter(9, yesterday[0], today[0]) },
        minutes: { heating: counter(9, yesterday[1], today[1]) },
      }),
      limits,
    );

  it('RATE-2 knows three levels with fixed limits', () => {
    expect([10, 9.9, 5, 4.9].map((minutes) => levelOf(minutes, limits))).toEqual([
      'long',
      'rather_short',
      'rather_short',
      'short_cycling',
    ]);
  });

  it('RATE-1 rates today, and yesterday as long as today has too few starts', () => {
    expect(rated([10, 200], [5, 20])).toMatchObject({
      day: { today: true },
      rating: { level: 'short_cycling', starts: 5, minutes: 4 },
    });
    expect(rated([10, 200], [4, 20])).toMatchObject({
      day: { today: false },
      rating: { level: 'long', minutes: 20 },
    });
  });

  it('RATE-3 does not rate days with few starts', () => {
    expect(rated([4, 200], [2, 20])).toMatchObject({
      day: { today: true },
      rating: { level: null, reason: 'few' },
    });
    expect(headline([], limits)).toBeNull();
    expect(headline(read({}).slice(2), limits)?.rating.reason).toBe('no_data');
  });

  it('RATE-3 does not rate incomplete days or days without minutes', () => {
    const starts = { all: counter(30, 30) };
    const [day] = read({ starts, hours: [] });
    expect(rateDay(day, limits)).toMatchObject({ level: null, reason: 'incomplete' });
    expect(rateDay(read({ starts })[1], limits).reason).toBe('no_data');
  });

  it('RATE-4 rates heating only, or both if they cannot be told apart', () => {
    const [, both] = read({
      starts: { all: counter(30, 30), dhw: counter(20, 20) },
      minutes: { all: counter(200, 200), dhw: counter(40, 40) },
    });
    expect(rateDay(both, limits)).toMatchObject({ scope: 'heating', minutes: 16 });
    const [, one] = read({ starts: { all: counter(9, 30) }, minutes: { all: counter(9, 90) } });
    expect(rateDay(one, limits)).toMatchObject({ scope: 'all', level: 'short_cycling' });
  });
});
