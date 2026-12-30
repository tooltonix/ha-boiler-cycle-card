import { lengthOf } from './burns';
import type { Amounts, BurnRecord, CalendarDay, Day, Span } from './types';

/** One entry of the long-term statistics of a counter. */
export interface Row {
  start: number;
  /** By how much the counter rose. Null: not known. */
  change: number | null;
  /** Its value at the end. */
  state: number | null;
}

/** What Home Assistant knows about one counter. */
export interface Counter {
  /** One row for each finished day. */
  days: Row[];
  /** Rows of a few minutes, from a little before today until now. */
  recent: Row[];
  /** The current value. */
  now: number | null;
}

export type Counters = Partial<Record<keyof Amounts, Counter>>;

const HOUR = 3_600_000;
/** Home Assistant takes a counter that falls by more than this share as started again. */
const RESET = 0.1;

const inside = ({ start, end }: Span, at: number): boolean => at >= start && at < end;

const total = (values: (number | null)[]): number | null => {
  const known = values.filter((value) => value !== null);
  return known.length > 0 ? known.reduce((sum, value) => sum + value, 0) : null;
};

/** How much a counter rose between two values (NUM-4). */
export function rise(before: number, after: number): number {
  if (after >= before) return after - before;
  return after < before * (1 - RESET) ? after : 0;
}

/** Finished rows of today, plus what happened since the last one (NUM-2). */
function soFar({ recent, now }: Counter, day: CalendarDay): number | null {
  const sum = total(recent.filter(({ start }) => inside(day, start)).map(({ change }) => change));
  const last = recent.findLast(({ state }) => state !== null)?.state ?? null;
  const rest = now === null || last === null ? null : rise(last, now);
  return total([sum, rest]);
}

/** A counter cannot run backwards, so a day that stays negative is damaged. */
const sound = (value: number | null): number | null => (value !== null && value < 0 ? null : value);

/** If only two of the three are counted, they give the third. */
function complement({ all, heating, dhw }: Amounts): Amounts {
  const minus = (part: number | null): number | null =>
    all === null || part === null ? null : sound(all - part);
  return {
    all: all ?? (heating !== null && dhw !== null ? heating + dhw : null),
    heating: heating ?? minus(dhw),
    dhw: dhw ?? minus(heating),
  };
}

export interface DayInput {
  days: CalendarDay[];
  now: number;
  starts: Counters;
  minutes: Counters;
  /** The beginnings of all hours for which a counter of starts has data. */
  hours: number[];
}

/** Days from the counters of the boiler (NUM-1 to NUM-5). */
export function daysFromCounters({ days, now, starts, minutes, hours }: DayInput): Day[] {
  const known = new Set(hours);
  const first = hours.length > 0 ? Math.min(...hours) : Number.POSITIVE_INFINITY;
  return days.map((day) => {
    const today = inside(day, now);
    const read = (counter: Counter | undefined): number | null => {
      if (!counter) return null;
      const value = today
        ? soFar(counter, day)
        : total(counter.days.filter(({ start }) => inside(day, start)).map((row) => row.change));
      return sound(value);
    };
    const amounts = (counters: Counters): Amounts =>
      complement({
        all: read(counters.all),
        heating: read(counters.heating),
        dhw: read(counters.dhw),
      });
    const result = { starts: amounts(starts), minutes: amounts(minutes) };
    // The current hour and the one before may not be in the statistics yet.
    const until = today ? now - 2 * HOUR : day.end;
    let complete = !inside(day, first) && Object.values(result.starts).some((n) => n !== null);
    for (let hour = day.start; complete && hour + HOUR <= until; hour += HOUR) {
      // Time zones with half hours: the statistics have the full hours of UTC.
      complete = known.has(Math.ceil(hour / HOUR) * HOUR);
    }
    return { ...day, ...result, complete, today };
  });
}

/** Without a counter, the burns in the history have to do (SRC-5). */
export function daysFromBurns(days: CalendarDay[], record: BurnRecord): Day[] {
  return days.map((day) => {
    const today = inside(day, record.end);
    const covered = day.start >= record.start && day.start < record.end;
    const burns = record.burns.filter(({ start }) => inside(day, start));
    const count = (use?: string): typeof burns => burns.filter((burn) => !use || burn.use === use);
    const starts = (use?: string): number | null =>
      covered ? count(use).filter(({ startKnown }) => startKnown).length : null;
    const minutes = (use?: string): number | null =>
      covered ? Math.round(count(use).reduce((sum, burn) => sum + lengthOf(burn), 0)) : null;
    return {
      ...day,
      starts: {
        all: starts(),
        heating: record.split ? starts('heating') : null,
        dhw: record.split ? starts('dhw') : null,
      },
      minutes: {
        all: minutes(),
        heating: record.split ? minutes('heating') : null,
        dhw: record.split ? minutes('dhw') : null,
      },
      complete: covered && !record.gaps.some((gap) => gap.end > day.start && gap.start < day.end),
      today,
    };
  });
}

/** Minutes per start. Null: nothing to divide. */
export function perStart(day: Pick<Day, 'starts' | 'minutes'>, use: keyof Amounts): number | null {
  const [starts, minutes] = [day.starts[use], day.minutes[use]];
  return starts === null || minutes === null || starts === 0 ? null : minutes / starts;
}

/** How many starts of a day the history lacks (NUM-8). Null: it does not have the whole day. */
export function missedStarts(day: Day, record: BurnRecord): number | null {
  const covered = record.start <= day.start && (day.today || record.end >= day.end);
  const gap = record.gaps.some(({ start, end }) => end > day.start && start < day.end);
  if (day.starts.all === null || !covered || gap) return null;
  const seen = record.burns.filter(({ start }) => inside(day, start)).length;
  return Math.max(0, day.starts.all - seen);
}
