import type { Counter, Row } from '../model/days';
import type { CalendarDay, Change } from '../model/types';

/** The part of `hass` that sends a command to Home Assistant. */
export type CallWS = <T>(message: { type: string } & Record<string, unknown>) => Promise<T>;

const HOUR = 3_600_000;
/** The longest past that is shown. */
const YEARS = 10 * 366 * 24 * HOUR;
/** How far back single burns are shown. Home Assistant keeps the history for 10 days by default. */
export const HISTORY_DAYS = 10;
const OVERLAP = 60_000;
const DELAY = 10_000;

/** States as Home Assistant sends them: `s` is the state, the times are seconds. */
interface RawState {
  s: string;
  lu: number;
  lc?: number;
}

interface RawRow {
  start: number;
  change?: number | null;
  state?: number | null;
  mean?: number | null;
}

/** The average of a day. */
export interface Mean {
  start: number;
  mean: number;
}

/** Only `on` and `off` say something. All else means that the source had no data (SRC-8). */
export const readOn = (state: string | undefined): boolean | null =>
  state === 'on' ? true : state === 'off' ? false : null;

/** A counter as a number. Null: missing or damaged (SRC-8). */
export function readNumber(state: string | undefined): number | null {
  const value = state?.trim() ? Number(state) : Number.NaN;
  return Number.isFinite(value) ? value : null;
}

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const list = <T>(value: unknown): T[] => (Array.isArray(value) ? value : []);

export const readHistory = (states: unknown): Change[] =>
  list<RawState>(states)
    .map(({ s, lc, lu }) => ({ at: (lc ?? lu) * 1000, on: readOn(s) }))
    .filter(({ at }) => Number.isFinite(at));

export const readRows = (rows: unknown): Row[] =>
  list<RawRow>(rows)
    .map(({ start, change, state }) => ({ start, change: finite(change), state: finite(state) }))
    .filter(({ start }) => Number.isFinite(start));

const readMeans = (rows: unknown): Mean[] =>
  list<RawRow>(rows).flatMap(({ start, mean }) => {
    const value = finite(mean);
    return value === null ? [] : [{ start, mean: value }];
  });

/** What was loaded so far. */
export interface Loaded {
  /** Changes by entity. */
  history: Map<string, Change[]>;
  /** Where the history begins. */
  from: number;
  days: Map<string, Row[]>;
  recent: Map<string, Row[]>;
  /** The beginnings of the hours that have data. */
  hours: number[];
  hoursFrom: number;
  outdoor: Mean[];
  /** `days` and `outdoor` go back to the beginning. */
  everything: boolean;
}

export interface Wanted {
  /** Burner, hot water. */
  states: string[];
  counters: string[];
  /** The counter that says which hours have data. */
  reference: string | undefined;
  outdoor?: string | undefined;
}

const iso = (at: number): string => new Date(at).toISOString();

/** Adds rows. Those that begin at the same time replace the old ones. */
function merge<T extends { start: number }>(old: T[], more: T[]): T[] {
  const first = more[0]?.start ?? Number.POSITIVE_INFINITY;
  return [...old.filter(({ start }) => start < first), ...more];
}

/** Loads history and statistics, after the first time only what is new (PERF-5). */
export class Recorder {
  readonly loaded: Loaded = {
    history: new Map(),
    from: Number.POSITIVE_INFINITY,
    days: new Map(),
    recent: new Map(),
    hours: [],
    hoursFrom: Number.POSITIVE_INFINITY,
    outdoor: [],
    everything: false,
  };
  private historyUntil: number | null = null;
  /** The day and the first day of the last request. Another one loads everything again. */
  private range = '';
  private recentFrom = 0;

  get historyLoaded(): boolean {
    return this.historyUntil !== null;
  }

  get statisticsLoaded(): boolean {
    return this.range !== '';
  }

  constructor(private readonly wanted: Wanted) {}

  /** A change that was seen live. Between two requests there can be several. */
  note(id: string, change: Change): void {
    const known = this.loaded.history.get(id) ?? [];
    if (change.at <= (known.at(-1)?.at ?? Number.NEGATIVE_INFINITY)) return;
    this.loaded.history.set(id, [...known, change]);
  }

  async loadHistory(callWS: CallWS, now: number): Promise<void> {
    const { states } = this.wanted;
    if (states.length === 0) return;
    // Home Assistant writes with a short delay, so the last minute is asked for again.
    const start =
      this.historyUntil === null ? now - HISTORY_DAYS * 24 * HOUR : this.historyUntil - OVERLAP;
    const answer = await callWS<Record<string, unknown>>({
      type: 'history/history_during_period',
      start_time: iso(start),
      end_time: iso(now),
      entity_ids: states,
      minimal_response: true,
      no_attributes: true,
      significant_changes_only: false,
    });
    const { history } = this.loaded;
    for (const id of states) {
      const known = history.get(id) ?? [];
      history.set(id, [
        ...known.filter(({ at }) => at < start),
        ...readHistory(answer[id]),
        // Seen live while Home Assistant was still writing or answering.
        ...known.filter(({ at }) => at > now - DELAY),
      ]);
    }
    this.loaded.from = Math.min(this.loaded.from, start);
    this.historyUntil = now;
  }

  /** `days` ends with today. One more day is loaded to see whether the record begins in them. */
  async loadStatistics(callWS: CallWS, days: CalendarDay[]): Promise<void> {
    const { counters, reference } = this.wanted;
    const [first, today] = [days[0], days.at(-1)];
    if (counters.length === 0 || !first || !today) return;
    const ask = (start: number, period: string, ids: string[]) =>
      callWS<Record<string, unknown>>({
        type: 'recorder/statistics_during_period',
        start_time: iso(start),
        statistic_ids: ids,
        period,
        types: ['change', 'state'],
      });
    const { loaded } = this;
    const range = `${first.date} ${today.date}`;
    const fresh = this.range !== range;
    const begin = first.start - 24 * HOUR;
    const recentFrom = fresh ? today.start - HOUR : this.recentFrom;
    const hoursFrom = fresh ? begin : (loaded.hours.at(-1) ?? begin);
    const [, recent, hours] = await Promise.all([
      fresh ? this.loadDays(callWS, begin) : null,
      ask(recentFrom, '5minute', counters),
      reference ? ask(hoursFrom, 'hour', [reference]) : null,
    ]);
    let newest = recentFrom;
    for (const id of counters) {
      const rows = merge(fresh ? [] : (loaded.recent.get(id) ?? []), readRows(recent[id]));
      loaded.recent.set(id, rows);
      newest = Math.max(newest, rows.at(-1)?.start ?? newest);
    }
    if (hours && reference) {
      const more = readRows(hours[reference]).map(({ start }) => start);
      const from = more[0] ?? Number.POSITIVE_INFINITY;
      loaded.hours = [...(fresh ? [] : loaded.hours.filter((at) => at < from)), ...more];
    }
    if (fresh) loaded.hoursFrom = first.start;
    this.recentFrom = newest;
    this.range = range;
  }

  /** One row for each day since then. */
  private async loadDays(callWS: CallWS, start: number): Promise<void> {
    const { counters, outdoor } = this.wanted;
    const ask = (statistic_ids: string[], types: string[]) =>
      callWS<Record<string, unknown>>({
        type: 'recorder/statistics_during_period',
        start_time: iso(start),
        statistic_ids,
        period: 'day',
        types,
      });
    const [rows, means] = await Promise.all([
      ask(counters, ['change', 'state']),
      outdoor ? ask([outdoor], ['mean']) : null,
    ]);
    const { loaded } = this;
    for (const id of counters) {
      loaded.days.set(id, merge(loaded.days.get(id) ?? [], readRows(rows[id])));
    }
    if (means && outdoor) loaded.outdoor = merge(loaded.outdoor, readMeans(means[outdoor]));
  }

  /** Every day since the boiler was first recorded (PAST-4). Only when somebody asks for it. */
  async loadEverything(callWS: CallWS, now: number): Promise<void> {
    if (this.wanted.counters.length > 0) await this.loadDays(callWS, now - YEARS);
    this.loaded.everything = true;
  }

  counter(id: string | undefined, state: string | undefined): Counter | undefined {
    if (!id) return undefined;
    const { days, recent } = this.loaded;
    return { days: days.get(id) ?? [], recent: recent.get(id) ?? [], now: readNumber(state) };
  }
}
