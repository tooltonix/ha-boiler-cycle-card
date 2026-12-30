/** All times are milliseconds since the epoch, all lengths of time are minutes. */

export const MINUTE = 60_000;

export type Use = 'heating' | 'dhw';

/** A state that was recorded. Null: the source had no data from then on. */
export interface Change {
  at: number;
  on: boolean | null;
}

export interface Burn {
  start: number;
  /** The end of the record if the burner is still on. */
  end: number;
  use: Use;
  /** False if the burner was already on when the data began. */
  startKnown: boolean;
  /** False if the data were interrupted. */
  endKnown: boolean;
  running: boolean;
}

export interface Span {
  start: number;
  end: number;
}

/** What the history says about a span of time. */
export interface BurnRecord extends Span {
  burns: Burn[];
  /** False: nothing says whether a burn was for hot water, so `use` means nothing. */
  split: boolean;
  /** Times without data. */
  gaps: Span[];
}

export interface Phase extends Span {
  count: number;
  /** Average length of its burns. */
  minutes: number;
}

/** Null: not known. */
export interface Amounts {
  all: number | null;
  heating: number | null;
  dhw: number | null;
}

export interface CalendarDay extends Span {
  /** For example "2026-01-15". */
  date: string;
}

export interface Day extends CalendarDay {
  starts: Amounts;
  minutes: Amounts;
  /** From the gas meter, in its unit. Missing: not known. */
  gas?: number;
  /** False if data are missing. Such a day is not rated. */
  complete: boolean;
  today: boolean;
}

export interface Thresholds {
  long_burn: number;
  short_burn: number;
  short_pause: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { long_burn: 10, short_burn: 5, short_pause: 10 };
