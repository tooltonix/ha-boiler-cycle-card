/** Puts together what the card shows, from the loaded data and the live states. No drawing here. */
import type { HassEntity } from './ha/types';
import { readBurns } from './model/burns';
import { lastDays } from './model/calendar';
import { type Counter, type Counters, daysFromBurns, daysFromCounters } from './model/days';
import type { Amounts, BurnRecord, CalendarDay, Change, Day, Use } from './model/types';
import { DETAILS, type DetailIds } from './sources/details';
import { HISTORY_DAYS, type Recorder, readOn } from './sources/recorder';
import type { Boiler, Role } from './sources/source';

export type Entities = Boiler['entities'];
export type States = Record<string, HassEntity | undefined>;

const COUNTERS: Role[] = [
  'starts',
  'minutes',
  'heating_starts',
  'heating_minutes',
  'dhw_starts',
  'dhw_minutes',
];

/** The counter that says for which hours there are data. */
const referenceOf = ({ starts, heating_starts, dhw_starts }: Entities): string | undefined =>
  starts ?? heating_starts ?? dhw_starts;

export const hasCounter = ({ starts, heating_starts }: Entities): boolean =>
  Boolean(starts ?? heating_starts);

export const wantedOf = (entities: Entities) => ({
  states: [entities.burner, entities.dhw_active].filter((id) => id !== undefined),
  counters: [...COUNTERS, 'gas' as const]
    .map((role) => entities[role])
    .filter((id) => id !== undefined),
  reference: referenceOf(entities),
  outdoor: entities.outdoor,
  details: Object.fromEntries(
    DETAILS.flatMap((role) => (entities[role] ? [[role, entities[role]]] : [])),
  ) as DetailIds,
});

const timeOf = (iso: string | undefined): number | null => {
  const at = Date.parse(iso ?? '');
  return Number.isFinite(at) ? at : null;
};

const isGone = (entity: HassEntity | undefined): boolean =>
  !entity || entity.state === 'unavailable' || entity.state === 'unknown';

/** Without a connection since then (NOW-3). Null: connected. */
export function goneSince(entities: Entities, states: States): { since: number | null } | null {
  const id = entities.burner ?? referenceOf(entities);
  const entity = id ? states[id] : undefined;
  return isGone(entity) ? { since: timeOf(entity?.last_changed) } : null;
}

/** Adds the live states to the recorded ones. */
export function noteStates(entities: Entities, recorder: Recorder, states: States): void {
  for (const id of wantedOf(entities).states) {
    const entity = states[id];
    const at = timeOf(entity?.last_changed);
    if (entity && at !== null) recorder.note(id, { at, on: readOn(entity.state) });
  }
}

export function readRecord(entities: Entities, recorder: Recorder, now: number): BurnRecord | null {
  if (!entities.burner || !recorder.historyLoaded) return null;
  const changes = (id: string | undefined): Change[] =>
    (id && recorder.loaded.history.get(id)) || [];
  return readBurns(
    changes(entities.burner),
    entities.dhw_active ? changes(entities.dhw_active) : null,
    {
      start: Math.max(recorder.loaded.from, now - HISTORY_DAYS * 86_400_000),
      end: now,
    },
  );
}

export function readDays(
  entities: Entities,
  recorder: Recorder,
  states: States,
  record: BurnRecord | null,
  days: CalendarDay[],
  now: number,
): Day[] | null {
  if (!hasCounter(entities)) return record && daysFromBurns(days, record);
  if (!recorder.statisticsLoaded) return null;
  const counters = (all: Role, heating: Role, dhw: Role): Counters => {
    const result: Counters = {};
    const add = (use: keyof Amounts, role: Role): void => {
      const id = entities[role];
      const counter: Counter | undefined = recorder.counter(id, id && states[id]?.state);
      if (counter) result[use] = counter;
    };
    add('all', all);
    add('heating', heating);
    add('dhw', dhw);
    return result;
  };
  return daysFromCounters({
    days,
    now,
    starts: counters('starts', 'heating_starts', 'dhw_starts'),
    minutes: counters('minutes', 'heating_minutes', 'dhw_minutes'),
    gas: recorder.counter(entities.gas, entities.gas && states[entities.gas]?.state),
    hours: recorder.loaded.hours,
    hoursFrom: recorder.loaded.hoursFrom,
  });
}

/** Since the counters are recorded (PAST-4). Null: not loaded yet. */
export function allDays(
  entities: Entities,
  recorder: Recorder,
  states: States,
  now: number,
  timeZone: string,
): Day[] | null {
  const { everything, days } = recorder.loaded;
  if (!everything) return null;
  const first = Math.min(
    now,
    ...COUNTERS.map((role) => entities[role]).map((id) => (id && days.get(id)?.[0]?.start) || now),
  );
  const count = Math.round((now - first) / 86_400_000) + 2;
  const calendar = lastDays(now, count, timeZone).filter(({ end }) => end > first);
  return readDays(entities, recorder, states, null, calendar, now);
}

/** Average temperature outside for each date (COMP-3). */
export const readOutdoor = ({ loaded }: Recorder, days: CalendarDay[]): Map<string, number> => {
  const means = new Map(loaded.outdoor.map(({ start, mean }) => [start, mean]));
  return new Map(
    days.flatMap(({ date, start }) => {
      const mean = means.get(start);
      return mean === undefined ? [] : [[date, mean] as const];
    }),
  );
};

/** What has no long-term statistics (SRC-9). */
export function withoutStatistics(entities: Entities, recorder: Recorder): Role[] {
  if (!recorder.statisticsLoaded) return [];
  const { days, recent, outdoor } = recorder.loaded;
  const missing: Role[] = [...COUNTERS, 'gas' as const].filter((role) => {
    const id = entities[role];
    return id && !days.get(id)?.length && !recent.get(id)?.length;
  });
  return entities.outdoor && outdoor.length === 0 ? [...missing, 'outdoor'] : missing;
}

export interface Now {
  /** `on`: nothing says what for. */
  doing: Use | 'on' | 'off' | 'unknown';
  since: number | null;
}

/** What the boiler does right now (NOW-1). Null: there is no entity for it. */
export function readNow(entities: Entities, states: States): Now | null {
  if (!entities.burner) return null;
  const entity = states[entities.burner];
  const on = readOn(entity?.state);
  const since = timeOf(entity?.last_changed);
  if (on === null) return { doing: 'unknown', since: null };
  if (!on) return { doing: 'off', since };
  if (!entities.dhw_active) return { doing: 'on', since };
  return { doing: readOn(states[entities.dhw_active]?.state) ? 'dhw' : 'heating', since };
}
