import { perStart } from './days';
import type { Amounts, Day, Thresholds } from './types';

export type Level = 'long' | 'rather_short' | 'short_cycling';

/** With fewer starts, an average says nothing (RATE-3). */
export const MIN_STARTS = 5;

export interface Rating {
  /** Null: not rated, see `reason`. */
  level: Level | null;
  reason: 'few' | 'incomplete' | 'no_data' | null;
  /** `all`: the counters cannot tell heating from hot water (RATE-4). */
  scope: keyof Amounts;
  starts: number | null;
  minutes: number | null;
}

export function levelOf(minutesPerStart: number, limits: Thresholds): Level {
  if (minutesPerStart >= limits.long_burn) return 'long';
  return minutesPerStart >= limits.short_burn ? 'rather_short' : 'short_cycling';
}

export function rateDay(day: Day, limits: Thresholds): Rating {
  const scope = day.starts.heating === null ? 'all' : 'heating';
  const starts = day.starts[scope];
  const minutes = perStart(day, scope);
  const rating = { level: null, scope, starts, minutes } as const;
  if (starts === null) return { ...rating, reason: 'no_data' };
  if (!day.complete) return { ...rating, reason: 'incomplete' };
  if (starts < MIN_STARTS) return { ...rating, reason: 'few' };
  if (minutes === null) return { ...rating, reason: 'no_data' };
  return { ...rating, level: levelOf(minutes, limits), reason: null };
}

/** The day at the top: today, or yesterday as long as today says too little (RATE-1). */
export function headline(days: Day[], limits: Thresholds): { day: Day; rating: Rating } | null {
  const [day, before] = [days.at(-1), days.at(-2)];
  if (!day) return null;
  const rating = rateDay(day, limits);
  if (rating.level !== null || !before) return { day, rating };
  const yesterday = rateDay(before, limits);
  return yesterday.level === null ? { day, rating } : { day: before, rating: yesterday };
}
