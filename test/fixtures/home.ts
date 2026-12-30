/** An invented boiler in a fake Home Assistant. All numbers of the card come from its burns. */
import type { HassEntity, HomeAssistant, RegistryEntry } from '../../src/ha/types';
import { lastDays } from '../../src/model/calendar';
import type { Use } from '../../src/model/types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAYS = 45;
/** Not part of EMS-ESP, so it must be chosen by hand. */
export const OUTDOOR = 'sensor.outdoor_temperature';
export const GAS = 'sensor.gas_meter';
/** m³ in a minute of flame. */
const GAS_RATE = 0.02;

export const DEVICE = 'boiler-device';
/** Name in EMS-ESP → entity in this home. */
export const ENTITIES = {
  burnstarts: 'sensor.boiler_starts',
  burnworkmin: 'sensor.boiler_minutes',
  heatstarts: 'sensor.boiler_heating_starts',
  heatworkmin: 'sensor.boiler_heating_minutes',
  dhw_starts: 'sensor.boiler_water_starts',
  dhw_workm: 'sensor.boiler_water_minutes',
  burngas: 'binary_sensor.boiler_flame',
  tapwateractive: 'binary_sensor.boiler_water',
  curburnpow: 'sensor.boiler_power',
  curflowtemp: 'sensor.boiler_flow',
  selflowtemp: 'sensor.boiler_flow_target',
} as const;
export type Name = keyof typeof ENTITIES;

interface Fire {
  start: number;
  end: number;
  use: Use;
  /** Too short to be recorded, but counted by the boiler. */
  hidden?: boolean;
}
interface Hole {
  start: number;
  end: number;
}

/** [Minutes since midnight, length, hot water] */
const TODAY: [number, number, boolean?][] = [
  [365, 48],
  [430, 22],
  [480, 14],
  [512, 12],
  [540, 14, true],
  // Thirteen short burns in a row, together a cycling phase.
  ...Array.from({ length: 13 }, (_, n): [number, number] => [580 + n * 11, 3 + (n % 3 ? 0 : 1)]),
  [775, 9],
  [828, 16],
  [880, 21],
  [930, 26],
  [985, 18],
  [1040, 33],
  [1095, 12, true],
  [1130, 24],
  [1180, 28],
  [1240, 31],
  [1290, 17],
];

function createFires(now: number, count: number, timeZone: string): Fire[] {
  let seed = 7;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const days = lastDays(now, count, timeZone);
  return days.flatMap(({ start: midnight }, index) => {
    const back = count - 1 - index;
    const fires: Fire[] = [];
    const add = (at: number, minutes: number, water = false, hidden = false): void => {
      const start = midnight + Math.round(at) * MINUTE;
      const end = start + Math.round(minutes) * MINUTE;
      fires.push({ start, end, use: water ? 'dhw' : 'heating', ...(hidden ? { hidden } : {}) });
    };
    if (back === 0) {
      for (const day of TODAY) add(...day);
      return fires;
    }
    // The boiler was adjusted step by step, so older days have more cycling.
    const good = back > 20 ? 0.25 : back > 9 ? 0.55 : 0.85;
    let water = 0;
    for (let at = 360 + random() * 15; at < 1320; at += 14) {
      if (random() < 0.03 || (at > 1130 && water === 0)) {
        const minutes = 9 + random() * 9;
        add(at, minutes, true);
        water++;
        at += minutes;
        continue;
      }
      const short = random() > good;
      const count = short ? 4 + Math.floor(random() * 4) : 1;
      for (let n = 0; n < count; n++) {
        const minutes = short ? 3 + random() * 1.4 : 12 + random() * 22;
        add(at, minutes);
        at += minutes + (short ? 6 + random() * 3 : 22 + random() * 30);
      }
    }
    if (back === 4) for (let n = 0; n < 6; n++) add(200 + n * 12, 1, false, true);
    return fires;
  });
}

/** `on` and `off` for the history, without what is hidden. */
function changes(fires: Fire[], holes: Hole[], since: number, now: number) {
  const events: [number, string][] = [[Math.min(since, now) - HOUR, 'off']];
  for (const { start, end, hidden } of fires) {
    if (!hidden) events.push([start, 'on'], [end, 'off']);
  }
  const stateAt = (at: number): string =>
    fires.some(({ start, end, hidden }) => !hidden && start <= at && at < end) ? 'on' : 'off';
  for (const { start, end } of holes) events.push([start, 'unavailable'], [end, stateAt(end)]);
  return events
    .filter(([at, state]) => {
      const inside = holes.some(({ start, end }) => at > start && at < end);
      return at <= now && (!inside || state === 'unavailable');
    })
    .sort(([a], [b]) => a - b);
}

export interface Home {
  hass: HomeAssistant;
  /** Every command that was sent. */
  calls: { type: string }[];
}

export interface HomeOptions {
  now: number;
  timeZone?: string;
  language?: string;
  /** Names of EMS-ESP that exist. Default: all. */
  names?: Name[];
  disabled?: Name[];
  /** No connection since then. */
  goneSince?: number;
  /** Home Assistant has recorded the boiler only since then. */
  recordedSince?: number;
  /** No long-term statistics at all. */
  noStatistics?: boolean;
  /** Commands that fail. */
  fail?: (type: string) => boolean;
  /** How many boilers there are. */
  boilers?: number;
  /** How many days ago the first burn was. */
  days?: number;
  /** Whether there is a gas meter. */
  gas?: boolean;
  /** Average temperature outside so many days ago. */
  outdoor?: (back: number) => number;
}

export function createHome(options: HomeOptions): Home {
  const { now, timeZone = 'UTC', language = 'en', goneSince } = options;
  const { names = Object.keys(ENTITIES) as Name[], disabled = [], boilers = 1 } = options;
  const recordedSince = options.recordedSince ?? Number.NEGATIVE_INFINITY;
  const { days: length = DAYS, outdoor } = options;
  const fires = createFires(now, length, timeZone);
  const days = lastDays(now, length, timeZone);
  const midnight = (back: number): number => days[length - 1 - back]?.start ?? now;
  /** A gap of some hours five days ago, and a day without anything 18 days ago. */
  const holes: Hole[] = [
    { start: midnight(18), end: midnight(17) },
    { start: midnight(5) + 12 * HOUR, end: midnight(5) + 15 * HOUR },
  ];
  if (goneSince !== undefined) holes.push({ start: goneSince, end: Number.POSITIVE_INFINITY });
  const end = Math.min(now, goneSince ?? now);

  /** The fires for one use, and how long all the ones before each of them burned. */
  const known = new Map<string, { mine: Fire[]; before: number[] }>();
  const sums = (use: Use | 'all') => {
    const old = known.get(use);
    if (old) return old;
    const mine = fires.filter((fire) => use === 'all' || fire.use === use);
    mine.sort((a, b) => a.start - b.start);
    let sum = 0;
    const before = mine.map(({ start, end }) => {
      sum += end - start;
      return sum - end + start;
    });
    const fresh = { mine, before };
    known.set(use, fresh);
    return fresh;
  };
  /** What the boiler has counted up to a time. */
  const count = (name: Name, at: number): number => {
    const { mine, before } = sums(
      name.startsWith('heat') ? 'heating' : name.startsWith('dhw') ? 'dhw' : 'all',
    );
    // How many fires had begun by then, found by halving.
    let [low, high] = [0, mine.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((mine[middle]?.start ?? at) <= at) low = middle + 1;
      else high = middle;
    }
    if (name.endsWith('starts')) return 40_000 + low;
    const last = mine[low - 1];
    const minutes = last ? (before[low - 1] ?? 0) + Math.min(last.end, at) - last.start : 0;
    return 900_000 + Math.floor(minutes / MINUTE);
  };
  const isKnown = (from: number, to: number): boolean =>
    from <= end &&
    to > recordedSince &&
    !holes.some((hole) => hole.start <= from && hole.end >= to);

  const rows = (name: Name, period: string, from: number) => {
    const spans =
      period === 'day'
        ? days
        : (() => {
            const step = period === 'hour' ? HOUR : 5 * MINUTE;
            const first = Math.ceil(from / step) * step;
            const length = Math.max(0, Math.floor((now - first) / step));
            return Array.from({ length }, (_, n) => ({
              start: first + n * step,
              end: first + (n + 1) * step,
            }));
          })();
    return spans
      .filter((span) => span.start >= from && isKnown(span.start, span.end))
      .map((span) => {
        const state = count(name, Math.min(span.end, now) - 1);
        const since = Math.max(span.start, recordedSince);
        return { start: span.start, state, change: state - count(name, since - 1) };
      });
  };

  const flame = changes(fires, holes, recordedSince, now);
  const water = changes(
    fires.filter(({ use }) => use === 'dhw'),
    holes,
    recordedSince,
    now,
  );
  const history = (id: string, from: number, to: number) => {
    const all = id === ENTITIES.burngas ? flame : water;
    const recorded = all.filter(([at]) => at >= recordedSince || recordedSince < from);
    const before = recorded.filter(([at]) => at <= from).at(-1);
    return [...(before ? [before] : []), ...recorded.filter(([at]) => at > from && at <= to)].map(
      ([at, s]) => ({ s, lu: at / 1000 }),
    );
  };

  /** One value a minute: short burns reach the target, long ones do not. */
  const measured = (id: string, from: number, to: number) => {
    const values: [number, number][] = [];
    for (let at = from; at <= Math.min(to, end); at += MINUTE) {
      const fire = fires.find((one) => one.start <= at && at < one.end);
      const age = fire ? (at - fire.start) / MINUTE : 0;
      const short = fire && fire.end - fire.start < 5 * MINUTE;
      values.push([
        at,
        id === ENTITIES.selflowtemp
          ? 55
          : id === ENTITIES.curburnpow
            ? fire
              ? 43
              : 0
            : id === OUTDOOR
              ? (outdoor?.(Math.round((now - at) / (24 * HOUR))) ?? 0)
              : fire
                ? 45 + age * (short ? 5 : 0.4)
                : 45,
      ]);
    }
    return values.map(([at, value]) => ({ s: String(value), lu: at / 1000 }));
  };

  const burning = fires.find((fire) => !fire.hidden && fire.start <= now && now < fire.end);
  const state = (name: Name): HassEntity => {
    const changed = (events: [number, string][]): string =>
      new Date(events.at(-1)?.[0] ?? now).toISOString();
    if (goneSince !== undefined) {
      return {
        state: 'unavailable',
        attributes: {},
        last_changed: new Date(goneSince).toISOString(),
      };
    }
    const value = (state: string | number, unit: string): HassEntity => ({
      state: String(state),
      attributes: { unit_of_measurement: unit },
      last_changed: new Date(now).toISOString(),
    });
    switch (name) {
      case 'burngas':
        return { state: burning ? 'on' : 'off', attributes: {}, last_changed: changed(flame) };
      case 'tapwateractive':
        return {
          state: burning?.use === 'dhw' ? 'on' : 'off',
          attributes: {},
          last_changed: changed(water),
        };
      case 'curburnpow':
        return value(burning ? 32 : 0, '%');
      case 'curflowtemp':
        return value(burning ? 52.4 : 41, '°C');
      case 'selflowtemp':
        return value(55, '°C');
      default:
        return value(count(name, now), name.endsWith('starts') ? '' : 'min');
    }
  };

  const registry: RegistryEntry[] = [];
  for (let n = 0; n < boilers; n++) {
    for (const name of names) {
      const off = disabled.includes(name);
      registry.push({
        entity_id: n ? `${ENTITIES[name]}_${n + 1}` : ENTITIES[name],
        unique_id: boilers > 1 ? `gateway${n + 1}_boiler_${name}` : `boiler_${name}`,
        platform: 'mqtt',
        device_id: n ? `${DEVICE}-${n + 1}` : DEVICE,
        disabled_by: off ? 'integration' : null,
      } as RegistryEntry);
    }
  }
  const states: HomeAssistant['states'] = {};
  for (const name of names) if (!disabled.includes(name)) states[ENTITIES[name]] = state(name);

  if (outdoor) {
    states[OUTDOOR] = { state: String(outdoor(0)), attributes: { unit_of_measurement: '°C' } };
  }

  const gasAt = (minutes: number): number => Math.round(minutes * GAS_RATE * 100) / 100;
  if (options.gas) {
    states[GAS] = {
      state: String(gasAt(count('burnworkmin', now))),
      attributes: { unit_of_measurement: 'm³' },
    };
  }

  const calls: Home['calls'] = [];
  const answer = (message: { type: string } & Record<string, unknown>): unknown => {
    calls.push(message);
    if (options.fail?.(message.type)) throw { code: 'unknown_error', message: 'Not today' };
    const from = Date.parse(String(message.start_time));
    switch (message.type) {
      case 'config/entity_registry/list':
        return registry;
      case 'history/history_during_period': {
        const to = Date.parse(String(message.end_time));
        return Object.fromEntries(
          (message.entity_ids as string[]).map((id) => [
            id,
            id.startsWith('binary_sensor') ? history(id, from, to) : measured(id, from, to),
          ]),
        );
      }
      case 'recorder/statistics_during_period': {
        if (options.noStatistics) return {};
        return Object.fromEntries(
          (message.statistic_ids as string[]).flatMap((id): [string, object[]][] => {
            if (id === OUTDOOR && outdoor) {
              const means = days.map(({ start }, index) => ({
                start,
                mean: outdoor(length - 1 - index),
              }));
              return [[id, means.filter(({ start }) => start >= from)]];
            }
            if (id === GAS && options.gas) {
              const all = rows('burnworkmin', String(message.period), from);
              return [
                [
                  id,
                  all.map(({ start, state, change }) => ({
                    start,
                    state: gasAt(state),
                    change: gasAt(change),
                  })),
                ],
              ];
            }
            const name = names.find((one) => ENTITIES[one] === id);
            return name ? [[id, rows(name, String(message.period), from)]] : [];
          }),
        );
      }
      default:
        throw new Error(`The card must not send ${message.type}`);
    }
  };
  return {
    calls,
    hass: {
      states,
      entities: {},
      config: { time_zone: timeZone },
      language,
      locale: { language, time_format: '24' },
      callWS: async <T>(message: { type: string } & Record<string, unknown>) =>
        answer(message) as T,
    },
  };
}

/** Homes in which something is missing. */
export const SCENES = {
  normal: () => ({}),
  gone: (now: number) => ({ goneSince: now - 40 * MINUTE }),
  first: (now: number) => ({ recordedSince: now - 140 * MINUTE }),
  empty: () => ({ names: [] as Name[] }),
  failed: () => ({ fail: () => true }),
  disabled: () => ({
    disabled: ['heatstarts', 'heatworkmin', 'dhw_starts', 'dhw_workm'] as Name[],
  }),
  flame: () => ({ names: ['burngas'] as Name[] }),
  counters: () => ({ names: ['burnstarts', 'burnworkmin'] as Name[] }),
  several: () => ({ boilers: 2 }),
  statistics: () => ({ noStatistics: true }),
} satisfies Record<string, (now: number) => Partial<HomeOptions>>;
export type Scene = keyof typeof SCENES;
