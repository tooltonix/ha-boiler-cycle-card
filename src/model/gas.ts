/** Gas from the meter, and gas for each degree day (GAS). */
import type { Day } from './types';

export interface GasUse {
  total: number;
  perDay: number | null;
  /** Null: no temperatures outside, or it was too warm for heating. */
  perDegreeDay: number | null;
}

/**
 * Degree days G20/15, as usual in Germany: how much colder than 20 °C it was on average, but only
 * on days below 15 °C, because a home is not heated on the others.
 */
const LIMITS = { '°C': { room: 20, heating: 15 }, '°F': { room: 68, heating: 59 } };

export function degreeDays(outdoor: number, unit: string | undefined): number {
  const { room, heating } = unit === '°F' ? LIMITS['°F'] : LIMITS['°C'];
  return outdoor < heating ? room - outdoor : 0;
}

/** Null: there is no gas meter, or it was not recorded. */
export function gasOf(
  days: Day[],
  outdoor: ReadonlyMap<string, number>,
  unit: string | undefined,
): GasUse | null {
  const known = days.filter(({ gas }) => gas !== undefined);
  if (known.length === 0) return null;
  const sum = (some: Day[]): number => some.reduce((all, { gas = 0 }) => all + gas, 0);
  // A day that is not over yet has neither all its gas nor its average temperature.
  const finished = known.filter(({ complete, today }) => complete && !today);
  const cold = finished.flatMap((day) => {
    const mean = outdoor.get(day.date);
    const degrees = mean === undefined ? 0 : degreeDays(mean, unit);
    return degrees > 0 ? [{ day, degrees }] : [];
  });
  const degrees = cold.reduce((all, one) => all + one.degrees, 0);
  return {
    total: sum(known),
    perDay: finished.length > 0 ? sum(finished) / finished.length : null,
    // The sums, not the average of the days: a mild day counts less.
    perDegreeDay: degrees > 0 ? sum(cold.map(({ day }) => day)) / degrees : null,
  };
}
