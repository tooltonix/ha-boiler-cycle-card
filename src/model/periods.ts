/** Weeks, months and years, made of days (PAST-4). */
import type { Amounts, Day } from './types';

export const UNITS = ['week', 'month', 'year'] as const;
export type Unit = (typeof UNITS)[number];

/** Looks like a long day, so everything that shows a day can show it. The amounts are totals. */
export interface Period extends Day {
  unit: Unit;
  /** Average starts per day. */
  perDay: Amounts;
  /** Finished days with complete data. Only they count for the average. */
  counted: number;
  /** Finished days, also those without data. */
  finished: number;
}

const DAY = 86_400_000;

/** The date of the first day of the period, only from the date itself, so without a time zone. */
function firstDate(date: string, unit: Unit, firstWeekday: number): string {
  if (unit === 'year') return `${date.slice(0, 4)}-01-01`;
  if (unit === 'month') return `${date.slice(0, 7)}-01`;
  const at = Date.parse(date);
  const back = (new Date(at).getUTCDay() - firstWeekday + 7) % 7;
  return new Date(at - back * DAY).toISOString().slice(0, 10);
}

const USES = ['all', 'heating', 'dhw'] as const;

/** Sums that ignore what is not known. Null: nothing is known. */
export function addUp(days: Day[], what: 'starts' | 'minutes'): Amounts {
  const sum = (use: keyof Amounts): number | null => {
    const known = days.map((day) => day[what][use]).filter((value) => value !== null);
    return known.length > 0 ? known.reduce((all, value) => all + value, 0) : null;
  };
  return { all: sum('all'), heating: sum('heating'), dhw: sum('dhw') };
}

/** The average of complete, finished days. */
export function averages(days: Day[], what: 'starts' | 'minutes'): Amounts {
  const counted = days.filter(({ complete, today }) => complete && !today);
  const sums = addUp(counted, what);
  const result: Amounts = { all: null, heating: null, dhw: null };
  for (const use of USES) {
    const sum = sums[use];
    if (sum !== null) result[use] = sum / counted.length;
  }
  return result;
}

/** `days` are in order and without holes. `firstWeekday`: 0 is Sunday. */
export function periodsOf(days: Day[], unit: Unit, firstWeekday: number): Period[] {
  const groups = new Map<string, Day[]>();
  for (const day of days) {
    const date = firstDate(day.date, unit, firstWeekday);
    const group = groups.get(date);
    if (group) group.push(day);
    else groups.set(date, [day]);
  }
  return [...groups].map(([date, group]) => {
    const finished = group.filter(({ today }) => !today);
    const counted = finished.filter(({ complete }) => complete).length;
    const [first, last] = [group[0], group.at(-1)] as [Day, Day];
    return {
      date,
      unit,
      start: first.start,
      end: last.end,
      starts: addUp(group, 'starts'),
      minutes: addUp(group, 'minutes'),
      perDay: averages(group, 'starts'),
      counted,
      finished: finished.length,
      // One day with all data is enough for an average. Before the first day is over, today has to do.
      complete: counted > 0 || finished.length === 0,
      today: last.today,
    };
  });
}
