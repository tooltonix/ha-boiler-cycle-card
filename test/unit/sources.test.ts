import { describe, expect, it, vi } from 'vitest';
import type { RegistryEntry } from '../../src/ha/types';
import { lastDays } from '../../src/model/calendar';
import { findBoilers } from '../../src/sources/ems-esp';
import {
  type CallWS,
  Recorder,
  readHistory,
  readNumber,
  readRows,
} from '../../src/sources/recorder';
import { isEnough } from '../../src/sources/source';

const entry = (unique_id: string, entity_id: string, more: Partial<RegistryEntry> = {}) => ({
  unique_id,
  entity_id,
  platform: 'mqtt',
  device_id: 'boiler',
  ...more,
});

describe('EMS-ESP', () => {
  it('SRC-1 finds entities by unique ID, whatever they are called', () => {
    const [boiler] = findBoilers([
      entry('boiler_burnstarts', 'sensor.my_name'),
      entry('boiler_burngas', 'binary_sensor.flamme'),
      entry('boiler_nompower', 'number.other'),
      entry('thermostat_hc1_seltemp', 'sensor.other'),
      entry('boiler_heatstarts', 'sensor.elsewhere', { platform: 'demo' }),
    ]);
    expect(boiler).toEqual({
      device: 'boiler',
      entities: { starts: 'sensor.my_name', burner: 'binary_sensor.flamme' },
      disabled: {},
    });
    expect(boiler && isEnough(boiler)).toBe(true);
  });

  it.each([
    'boiler_dhw_starts',
    'ems-esp_boiler_dhw_starts',
    'boiler_wwstarts',
    'home_cellar_boiler_wwstarts',
  ])('SRC-1 knows the format of %s', (id) => {
    expect(findBoilers([entry(id, 'sensor.a')])[0]?.entities).toEqual({ dhw_starts: 'sensor.a' });
  });

  it('SRC-1 prefers the current name if both exist', () => {
    const both = [entry('boiler_wwstarts', 'sensor.old'), entry('boiler_dhw_starts', 'sensor.new')];
    for (const list of [both, [...both].reverse()]) {
      expect(findBoilers(list)[0]?.entities.dhw_starts).toBe('sensor.new');
    }
  });

  it('SRC-2 keeps several boilers apart', () => {
    const boilers = findBoilers([
      entry('a_boiler_burnstarts', 'sensor.a', { device_id: null }),
      entry('b_boiler_burnstarts', 'sensor.b', { device_id: null }),
    ]);
    expect(boilers.map(({ entities }) => entities.starts)).toEqual(['sensor.a', 'sensor.b']);
  });

  it('SRC-9 names entities that are disabled', () => {
    const [boiler] = findBoilers([
      entry('boiler_burnworkmin', 'sensor.minutes', { disabled_by: 'user' }),
      entry('boiler_wwstarts', 'sensor.old', { disabled_by: 'user' }),
      entry('boiler_dhw_starts', 'sensor.new'),
    ]);
    expect(boiler?.disabled).toEqual({ minutes: 'sensor.minutes' });
    expect(boiler && isEnough(boiler)).toBe(false);
  });
});

describe('values', () => {
  it('SRC-8 takes what it cannot read as missing', () => {
    const numbers = ['12', ' 3.5 ', '', 'unavailable', undefined].map(readNumber);
    expect(numbers).toEqual([12, 3.5, null, null, null]);
    expect(readHistory(undefined)).toEqual([]);
    const states = [{ s: 'on', lu: 5 }, { s: 'unavailable', lu: 9, lc: 8 }, { s: 'off' }];
    expect(readHistory(states)).toEqual([
      { at: 5000, on: true },
      { at: 8000, on: null },
    ]);
    expect(readRows([{ start: 1, change: 'x' }, { change: 2 }])).toEqual([
      { start: 1, change: null, state: null },
    ]);
  });
});

describe('recorder', () => {
  const HOUR = 3_600_000;
  const NOW = Date.parse('2026-01-15T14:02:00Z');
  const TODAY = Date.parse('2026-01-15T00:00:00Z');
  const wanted = { states: ['binary_sensor.b'], counters: ['sensor.s'], reference: 'sensor.s' };
  /** Answers by period. History has none. */
  const fake = (rows: Record<string, unknown>) => {
    const ws = vi.fn(async (message: Record<string, unknown>) => {
      return rows[String(message.period ?? 'history')] ?? {};
    });
    return { ws, callWS: ws as unknown as CallWS };
  };

  it('SRC-6 PERF-5 asks with commands for every user, then only for what is new', async () => {
    const recorder = new Recorder(wanted);
    const { ws, callWS } = fake({
      history: { 'binary_sensor.b': [{ s: 'off', lu: NOW / 1000 - 900 }] },
      day: { 'sensor.s': [{ start: TODAY - 24 * HOUR, change: 5, state: 50 }] },
      '5minute': { 'sensor.s': [{ start: TODAY, change: 1, state: 51 }] },
      hour: { 'sensor.s': [{ start: TODAY - HOUR }, { start: TODAY }] },
    });
    const days = lastDays(NOW, 7, 'UTC');
    await recorder.loadHistory(callWS, NOW);
    await recorder.loadStatistics(callWS, days);
    expect(new Set(ws.mock.calls.map(([{ type }]) => type))).toEqual(
      new Set(['history/history_during_period', 'recorder/statistics_during_period']),
    );
    expect(recorder.counter('sensor.s', '53')).toEqual({
      days: [{ start: TODAY - 24 * HOUR, change: 5, state: 50 }],
      recent: [{ start: TODAY, change: 1, state: 51 }],
      now: 53,
    });
    expect(recorder.counter(undefined, '1')).toBeUndefined();

    ws.mockClear();
    await recorder.loadHistory(callWS, NOW + 300_000);
    await recorder.loadStatistics(callWS, days);
    expect(ws.mock.calls.map(([{ period, start_time }]) => [period, start_time])).toEqual([
      // The last minute again, because Home Assistant writes with a delay.
      [undefined, new Date(NOW - 60_000).toISOString()],
      ['5minute', new Date(TODAY).toISOString()],
      ['hour', new Date(TODAY).toISOString()],
    ]);
    // The same rows again are no new ones.
    expect(recorder.loaded.hours).toEqual([TODAY - HOUR, TODAY]);
    expect(recorder.counter('sensor.s', 'x')?.recent).toHaveLength(1);

    ws.mockClear();
    await recorder.loadStatistics(callWS, lastDays(NOW + 24 * HOUR, 7, 'UTC'));
    expect(ws.mock.calls.map(([{ period }]) => period)).toEqual(['day', '5minute', 'hour']);
  });

  it('SRC-4 asks for nothing that does not exist', async () => {
    const { ws, callWS } = fake({});
    const days = lastDays(NOW, 7, 'UTC');
    const none = new Recorder({ states: [], counters: [], reference: undefined });
    await none.loadHistory(callWS, NOW);
    await none.loadStatistics(callWS, days);
    expect(ws).not.toHaveBeenCalled();
    const one = new Recorder({ ...wanted, reference: undefined });
    await one.loadStatistics(callWS, days);
    expect(one.loaded.hours).toEqual([]);
    expect(one.counter('sensor.s', '1')).toEqual({ days: [], recent: [], now: 1 });
  });
});
