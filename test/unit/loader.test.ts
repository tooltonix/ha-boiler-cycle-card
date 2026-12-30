import { describe, expect, it } from 'vitest';
import {
  allDays,
  goneSince,
  noteStates,
  readDays,
  readNow,
  readOutdoor,
  readRecord,
  withoutStatistics,
} from '../../src/facts';
import { LOADED_DAYS, Loader } from '../../src/loader';
import { viewRecord } from '../../src/model/burns';
import { lastDays } from '../../src/model/calendar';
import { missedStarts } from '../../src/model/days';
import type { Role } from '../../src/sources/source';
import { createHome, DEVICE, ENTITIES, type HomeOptions, OUTDOOR, SCENES } from '../fixtures/home';

const NOW = Date.parse('2026-01-15T14:00:00Z');
const MINUTE = 60_000;

async function load(more: Partial<HomeOptions> = {}, choice = {}) {
  const home = createHome({ now: NOW, ...more });
  const loader = new Loader(() => {});
  loader.choose({ device: undefined, entities: {}, ...choice });
  await loader.refresh(home.hass, NOW, 'UTC');
  const entities = loader.boiler?.entities ?? {};
  const { recorder } = loader;
  noteStates(entities, recorder, home.hass.states);
  const record = readRecord(entities, recorder, NOW);
  const calendar = lastDays(NOW, LOADED_DAYS, 'UTC');
  const days = readDays(entities, recorder, home.hass.states, record, calendar, NOW);
  return { ...home, loader, entities, recorder, record, days };
}
const types = (calls: { type: string }[]): string[] => calls.map(({ type }) => type);

describe('loading', () => {
  it('NUM-1 counters and history agree on the days without a gap', async () => {
    const { days, record } = await load();
    if (!days || !record) throw new Error('nothing loaded');
    expect(days).toHaveLength(LOADED_DAYS);
    const seen = days.slice(-8).map((day) => missedStarts(day, record));
    // Six starts were too short four days ago (NUM-8), and there is a gap the day before.
    expect(seen).toEqual([0, 0, null, 6, 0, 0, 0, 0]);
    expect(days.at(-1)).toMatchObject({
      starts: { all: 20, heating: 19, dhw: 1 },
      minutes: { all: 175, heating: 161, dhw: 14 },
    });
  });

  it('PERF-5 waits five minutes, then asks only for what is new', async () => {
    const { loader, hass, calls } = await load();
    expect(types(calls)).toHaveLength(5);
    await loader.refresh(hass, NOW + 4 * MINUTE, 'UTC');
    expect(calls).toHaveLength(5);
    await loader.refresh(hass, NOW + 5 * MINUTE, 'UTC');
    expect(types(calls).slice(5)).toEqual([
      'history/history_during_period',
      'recorder/statistics_during_period',
      'recorder/statistics_during_period',
    ]);
  });

  it('NUM-3 loads everything again when a new day begins', async () => {
    const midnight = Date.parse('2026-01-16T00:00:00Z');
    const { hass, calls } = createHome({ now: midnight - MINUTE });
    const loader = new Loader(() => {});
    await loader.refresh(hass, midnight - MINUTE, 'UTC');
    calls.length = 0;
    await loader.refresh(hass, midnight + MINUTE, 'UTC');
    expect(calls).toHaveLength(4);
  });

  it('looks for the entities again when the registry has changed', async () => {
    const { loader, hass, calls } = await load();
    calls.length = 0;
    await loader.refresh({ ...hass, entities: {} }, NOW + MINUTE, 'UTC');
    expect(types(calls)[0]).toBe('config/entity_registry/list');
  });

  it('USE-5 keeps the old data if a request fails, and tries again', async () => {
    let broken = false;
    const { loader, hass, recorder, calls } = await load({ fail: () => broken });
    broken = true;
    await loader.refresh(hass, NOW + 5 * MINUTE, 'UTC');
    expect(loader.failed).toBe(true);
    expect(loader.loadedAt).toBe(NOW);
    expect(loader.recorder).toBe(recorder);
    broken = false;
    calls.length = 0;
    await loader.refresh(hass, NOW + 6 * MINUTE, 'UTC');
    expect(calls).toHaveLength(0);
    await loader.refresh(hass, NOW + 10 * MINUTE, 'UTC');
    expect(loader.failed).toBe(false);
    expect(loader.loadedAt).toBe(NOW + 10 * MINUTE);
  });

  it('does not ask again and again if not even the entities can be read', async () => {
    const { loader, hass, calls } = await load({ fail: () => true });
    expect(loader.failed).toBe(true);
    expect(loader.boiler).toBeNull();
    await loader.refresh(hass, NOW + MINUTE, 'UTC');
    expect(calls).toHaveLength(1);
  });

  it('USE-5 shows one part if the other one fails', async () => {
    const { days, record, loader } = await load({ fail: (type) => type.startsWith('history') });
    expect(loader.failed).toBe(true);
    expect(record).toBeNull();
    expect(days?.at(-1)?.starts.heating).toBe(19);
  });
});

describe('all days', () => {
  it('PAST-4 PERF-5 loads them only when somebody wants them, and only once', async () => {
    const { loader, entities, recorder, hass, calls, days } = await load({ days: 500 });
    const everyDay = () => allDays(entities, recorder, hass.states, NOW, 'UTC');
    expect(everyDay()).toBeNull();
    calls.length = 0;
    loader.everything = true;
    await loader.refresh(hass, NOW + 1000, 'UTC');
    expect(types(calls)).toEqual(['recorder/statistics_during_period']);
    await loader.refresh(hass, NOW + 2000, 'UTC');
    expect(calls).toHaveLength(1);
    const all = everyDay();
    expect(all).toHaveLength(500);
    // Nobody knows when the first day of the record began.
    expect(all?.slice(0, 2).map(({ complete }) => complete)).toEqual([false, true]);
    // The last days are the same as before.
    expect(all?.slice(-LOADED_DAYS + 1)).toEqual(days?.slice(1));
  });

  it('PAST-4 has at least today without any statistics', async () => {
    const { loader, entities, recorder, hass } = await load(SCENES.statistics());
    loader.everything = true;
    await loader.refresh(hass, NOW + 1000, 'UTC');
    expect(allDays(entities, recorder, hass.states, NOW, 'UTC')?.at(-1)?.today).toBe(true);
  });

  it('COMP-3 reads the temperature outside only if an entity is chosen', async () => {
    const outdoor = (back: number) => back;
    const without = await load({ outdoor });
    expect(without.entities.outdoor).toBeUndefined();
    expect(readOutdoor(without.recorder, without.days ?? []).size).toBe(0);
    const { recorder, days, entities } = await load(
      { outdoor },
      { entities: { outdoor: OUTDOOR } },
    );
    expect(readOutdoor(recorder, days ?? []).get('2026-01-10')).toBe(5);
    expect(withoutStatistics(entities, recorder)).toEqual([]);
  });

  it('SRC-9 names an outdoor sensor without statistics', async () => {
    const { recorder, entities } = await load({}, { entities: { outdoor: OUTDOOR } });
    expect(withoutStatistics(entities, recorder)).toEqual(['outdoor']);
  });
});

describe('choosing entities', () => {
  it('SRC-2 takes the first boiler, or the chosen one', async () => {
    const first = await load({ boilers: 2 });
    expect(first.loader.count).toBe(2);
    expect(first.loader.boiler?.device).toBe(DEVICE);
    const second = await load({ boilers: 2 }, { device: `${DEVICE}-2` });
    expect(second.loader.count).toBe(1);
    expect(second.entities.starts).toBe(`${ENTITIES.burnstarts}_2`);
  });

  it('SRC-3 an entity chosen by hand wins, also without EMS-ESP', async () => {
    const mixed = await load({}, { entities: { starts: 'sensor.other' } });
    expect(mixed.entities).toMatchObject({ starts: 'sensor.other', burner: ENTITIES.burngas });
    const alone = await load({ names: [] }, { entities: { burner: 'binary_sensor.other' } });
    expect(alone.entities).toEqual({ burner: 'binary_sensor.other' });
  });

  it('SRC-9 an entity chosen by hand is no longer missing', async () => {
    const entities = { heating_starts: 'sensor.other' };
    const { loader } = await load(SCENES.disabled(), { entities });
    expect(Object.keys(loader.boiler?.disabled ?? {})).toEqual([
      'heating_minutes',
      'dhw_starts',
      'dhw_minutes',
    ]);
  });

  it('begins anew with another choice', async () => {
    const { loader, recorder } = await load({ boilers: 2 });
    loader.choose({ device: DEVICE, entities: {} });
    expect(loader.recorder).toBe(recorder);
    loader.choose({ device: `${DEVICE}-2`, entities: {} });
    expect(loader.recorder).not.toBe(recorder);
    expect(loader.loadedAt).toBeNull();
  });
});

describe('what is missing', () => {
  it('SRC-5 counts burns without a counter, and does not guess what they were for', async () => {
    const { days, record } = await load(SCENES.flame());
    expect(record?.split).toBe(false);
    expect(days?.at(-1)?.starts).toEqual({ all: 20, heating: null, dhw: null });
    expect(days?.[0]?.starts.all).toBeNull();
  });

  it('SRC-4 needs no history', async () => {
    const { days, record, entities, hass } = await load(SCENES.counters());
    expect(record).toBeNull();
    expect(readNow(entities, hass.states)).toBeNull();
    expect(days?.at(-1)?.starts).toEqual({ all: 20, heating: null, dhw: null });
  });

  it('SRC-9 names counters without statistics', async () => {
    const { entities, recorder } = await load(SCENES.statistics());
    const missing: Role[] = withoutStatistics(entities, recorder);
    expect(missing).toHaveLength(6);
    expect(withoutStatistics(entities, (await load()).recorder)).toEqual([]);
  });

  it('NOW-3 knows since when the boiler is gone', async () => {
    const { entities, hass } = await load(SCENES.gone(NOW));
    expect(goneSince(entities, hass.states)).toEqual({ since: NOW - 40 * MINUTE });
    expect(goneSince(entities, {})).toEqual({ since: null });
    const { entities: other, hass: fine } = await load();
    expect(goneSince(other, fine.states)).toBeNull();
  });
});

describe('live states', () => {
  const at = (minutes: number) => new Date(NOW + minutes * MINUTE).toISOString();
  const flame = (state: string, minutes: number) => ({
    [ENTITIES.burngas]: { state, attributes: {}, last_changed: at(minutes) },
  });

  it('NOW-1 says what the boiler does', async () => {
    const { entities } = await load();
    const water = (state: string) => ({
      [ENTITIES.tapwateractive]: { state, attributes: {}, last_changed: at(0) },
    });
    const since = NOW - MINUTE;
    const now = (states: object) => readNow(entities, states as never);
    expect(now({ ...flame('on', -1), ...water('off') })).toEqual({ doing: 'heating', since });
    expect(now({ ...flame('on', -1), ...water('on') })).toEqual({ doing: 'dhw', since });
    expect(now({ ...flame('off', -1), ...water('on') })).toEqual({ doing: 'off', since });
    expect(now({})).toEqual({ doing: 'unknown', since: null });
    expect(readNow({ burner: ENTITIES.burngas }, flame('on', -1))).toEqual({ doing: 'on', since });
  });

  it('keeps every live change until the next request', async () => {
    const { entities, recorder } = await load();
    noteStates(entities, recorder, flame('off', 1));
    noteStates(entities, recorder, flame('on', 2));
    noteStates(entities, recorder, flame('on', 2));
    noteStates(entities, recorder, flame('off', 3));
    const record = readRecord(entities, recorder, NOW + 4 * MINUTE);
    expect(record?.burns.slice(-2).map(({ start, end }) => [start - NOW, end - NOW])).toEqual([
      [-12 * MINUTE, MINUTE],
      [2 * MINUTE, 3 * MINUTE],
    ]);
  });

  it('keeps a live change that the answer does not have yet', async () => {
    const { entities, recorder, hass } = await load();
    noteStates(entities, recorder, flame('off', 1));
    // Home Assistant answers with what it knew before.
    await recorder.loadHistory(hass.callWS, NOW + MINUTE + 5000);
    expect(readRecord(entities, recorder, NOW + 2 * MINUTE)?.burns.at(-1)).toMatchObject({
      end: NOW + MINUTE,
      running: false,
    });
  });

  it('DAY-1 shows a burn that began before the 24 hours', async () => {
    const { record } = await load();
    if (!record) throw new Error('no record');
    const start = NOW - 5 * MINUTE;
    const view = viewRecord(record, { start, end: NOW });
    expect(view.burns).toHaveLength(1);
    expect(view.start).toBe(start);
  });
});
