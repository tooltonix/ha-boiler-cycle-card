/** Two times of the same length, side by side (COMP). */
import { perStart } from './days';
import { type GasUse, gasOf } from './gas';
import { addUp, averages } from './periods';
import type { Amounts, Day } from './types';

export interface Side {
  first: Day;
  last: Day;
  /** Days with complete data. Only they count (COMP-4). */
  counted: number;
  startsPerDay: number;
  minutesPerStart: number | null;
  /** Burner minutes per day. */
  burnerPerDay: number | null;
  /** Average temperature outside. */
  outdoor: number | null;
  gas: GasUse | null;
}

export interface Comparison {
  /** How many days each side has, also those without data. */
  length: number;
  /** `all`: the counters cannot tell heating from hot water. */
  scope: keyof Amounts;
  before: Side;
  after: Side;
}

/** The longest time on each side. */
export const MAX_DAYS = 30;

/** Average temperature outside, by date. */
export type Outdoor = ReadonlyMap<string, number>;

interface Weather {
  outdoor: Outdoor;
  /** °C, if nothing else is known. */
  unit?: string | undefined;
}

function sideOf(days: Day[], scope: keyof Amounts, { outdoor, unit }: Weather): Side | null {
  const [first, last] = [days[0], days.at(-1)];
  const counted = days.filter(({ complete }) => complete);
  const startsPerDay = averages(days, 'starts')[scope];
  if (!first || !last || startsPerDay === null) return null;
  const warm = counted.map(({ date }) => outdoor.get(date)).filter((value) => value !== undefined);
  return {
    first,
    last,
    counted: counted.length,
    startsPerDay,
    minutesPerStart: perStart(
      { starts: addUp(counted, 'starts'), minutes: addUp(counted, 'minutes') },
      scope,
    ),
    burnerPerDay: averages(days, 'minutes')[scope],
    // A few warm days without a value would distort the average.
    outdoor:
      warm.length === counted.length
        ? warm.reduce((sum, value) => sum + value, 0) / warm.length
        : null,
    gas: gasOf(counted, outdoor, unit),
  };
}

function compare(before: Day[], after: Day[], weather: Weather): Comparison | null {
  const all = [...before, ...after];
  const scope = all.every(({ starts }) => starts.heating === null) ? 'all' : 'heating';
  const sides = [before, after].map((days) => sideOf(days, scope, weather));
  const [one, two] = sides;
  return one && two ? { length: before.length, scope, before: one, after: two } : null;
}

/** The last days before today and as many before them (COMP-1). Null: too little is known. */
export function compareLast(days: Day[], length: number, weather: Weather): Comparison | null {
  const finished = days.filter(({ today }) => !today);
  if (finished.length < 2 * length) return null;
  return compare(finished.slice(-2 * length, -length), finished.slice(-length), weather);
}

/** The days before and after a change, without the day itself (COMP-2). */
export function compareAround(days: Day[], date: string, weather: Weather): Comparison | null {
  const finished = days.filter(({ today }) => !today);
  const before = finished.filter((day) => day.date < date);
  const after = finished.filter((day) => day.date > date);
  const length = Math.min(before.length, after.length, MAX_DAYS);
  return length > 0 ? compare(before.slice(-length), after.slice(0, length), weather) : null;
}

/** With a bigger difference, the weather alone may explain everything (COMP-3). */
const WEATHER = { '°C': 3, '°F': 5.4 };

export function weatherDiffers({ before, after }: Comparison, unit: string | undefined): boolean {
  if (before.outdoor === null || after.outdoor === null) return false;
  const most = unit === '°F' ? WEATHER['°F'] : WEATHER['°C'];
  return Math.abs(after.outdoor - before.outdoor) > most;
}
