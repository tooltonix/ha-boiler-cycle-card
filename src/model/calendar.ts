import type { CalendarDay } from './types';

const HOUR = 3_600_000;
const formats = new Map<string, Intl.DateTimeFormat>();

function formatOf(timeZone: string): Intl.DateTimeFormat {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formats.set(timeZone, format);
  }
  return format;
}

/** The time on the clock in that zone, written as if it were UTC. */
function localTime(at: number, timeZone: string): number {
  const part: Record<string, number> = {};
  for (const { type, value } of formatOf(timeZone).formatToParts(at)) part[type] = Number(value);
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = part;
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

/** The hour on the clock in that zone. */
export const localHour = (at: number, timeZone: string): number =>
  new Date(localTime(at, timeZone)).getUTCHours();

/** When the day begins whose midnight is written as if it were UTC. */
function startOfDay(midnight: number, timeZone: string): number {
  // The offsets before and after a possible change of the clock.
  const [before, after] = [midnight - 24 * HOUR, midnight + 24 * HOUR].map(
    (at) => midnight - (localTime(at, timeZone) - at),
  ) as [number, number];
  // Where the clock changes at midnight, that time exists twice or not at all. Like Home Assistant,
  // the first one counts, or the moment of the change.
  return localTime(before, timeZone) !== midnight && localTime(after, timeZone) === midnight
    ? after
    : before;
}

/** Ten years of days take a while, and they stay the same until midnight. */
const known = new Map<string, CalendarDay[]>();

/** The last days, oldest first, with today at the end. */
export function lastDays(now: number, count: number, timeZone: string): CalendarDay[] {
  const local = new Date(localTime(now, timeZone));
  const name = `${local.toISOString().slice(0, 10)} ${count} ${timeZone}`;
  let days = known.get(name);
  if (!days) {
    days = createDays(local, count, timeZone);
    if (known.size > 20) known.clear();
    known.set(name, days);
  }
  return days;
}

function createDays(local: Date, count: number, timeZone: string): CalendarDay[] {
  const midnight = (back: number): number =>
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - back);
  return Array.from({ length: count }, (_, index) => {
    const back = count - 1 - index;
    return {
      date: new Date(midnight(back)).toISOString().slice(0, 10),
      start: startOfDay(midnight(back), timeZone),
      end: startOfDay(midnight(back - 1), timeZone),
    };
  });
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** 0 is Sunday. `setting` comes from the profile in Home Assistant: a weekday or "language". */
export function firstWeekday(setting: string | undefined, language: string): number {
  const chosen = WEEKDAYS.indexOf(setting ?? '');
  if (chosen >= 0) return chosen;
  interface Week {
    firstDay: number;
  }
  // Older browsers have it as a property, and some do not know it at all.
  const locale = new Intl.Locale(language) as { getWeekInfo?(): Week; weekInfo?: Week };
  return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1) % 7;
}
