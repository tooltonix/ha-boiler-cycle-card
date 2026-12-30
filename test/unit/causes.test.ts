import { describe, expect, it } from 'vitest';
import { readBurns } from '../../src/model/burns';
import { type Cause, findCauses, type Samples } from '../../src/model/causes';
import { findPhases } from '../../src/model/phases';
import { type Change, DEFAULT_THRESHOLDS, MINUTE } from '../../src/model/types';
import { Details } from '../../src/sources/details';

const NONE: Samples = { flow: [], flow_target: [], power: [], outdoor: [] };
/** Pauses of different lengths, so that they are no pattern. */
const PAUSES = [4, 8, 6, 9];

interface Story {
  pauses?: number[];
  /** The highest flow temperature in each burn. */
  peaks?: number[];
  power?: number;
  outdoor?: number;
  /** Minutes between hot water and the first burn. */
  dhw?: number;
  unit?: string;
}

/** Burns of 3 minutes. The last one is long and ends the phase. */
function tell(story: Story): Cause[] {
  const { pauses = PAUSES, peaks = [], power, outdoor, dhw, unit } = story;
  const changes: Change[] = [{ at: 0, on: false }];
  const water: Change[] = [{ at: 0, on: false }];
  const samples: Samples = {
    flow: [],
    flow_target: [{ at: 0, value: 55 }],
    power: [],
    outdoor: [],
  };
  const burn = (from: number, to: number): void => {
    changes.push({ at: from * MINUTE, on: true }, { at: to * MINUTE, on: false });
  };
  let at = 60;
  if (dhw !== undefined) {
    burn(at - dhw - 10, at - dhw);
    water.push({ at: (at - dhw - 10) * MINUTE, on: true }, { at: (at - dhw) * MINUTE, on: false });
  }
  for (const [index, pause] of [...pauses, 0].entries()) {
    burn(at, at + 3);
    const peak = peaks[index];
    if (peak !== undefined) samples.flow.push({ at: (at + 2.9) * MINUTE, value: peak });
    if (power !== undefined) {
      samples.power.push({ at: (at + 1) * MINUTE, value: power });
      samples.power.push({ at: (at + 2.9) * MINUTE, value: 0 });
    }
    at += 3 + pause;
  }
  if (outdoor !== undefined) samples.outdoor.push({ at: 0, value: outdoor });
  const record = readBurns(changes, water, { start: 0, end: (at + 30) * MINUTE });
  const [phase] = findPhases(record, DEFAULT_THRESHOLDS);
  if (!phase) throw new Error('no phase');
  return findCauses(phase, record, samples, unit);
}
const kinds = (story: Story): string[] => tell(story).map(({ kind }) => kind);

describe('likely causes', () => {
  it('CAUSE-1 names none if the data show none', () => {
    expect(tell({})).toEqual([]);
    expect(tell({ peaks: [48, 49, 50, 50, 49], outdoor: 2, dhw: 40, power: 80 })).toEqual([]);
  });

  it('CAUSE-2 the flow reaches its target within a short burn', () => {
    // As measured with a real boiler: it stops a little below or above the target.
    expect(tell({ peaks: [55.7, 54.8, 54.4, 54.8, 55], power: 43 })).toEqual([
      { kind: 'heat', count: 5, all: 5, power: 43 },
    ]);
    expect(tell({ peaks: [55, 55, 55, 55, 50] })).toEqual([
      { kind: 'heat', count: 4, all: 5, power: null },
    ]);
    expect(kinds({ peaks: [55, 55, 55, 50, 50] })).toEqual([]);
    // Two burns with data say nothing.
    expect(kinds({ peaks: [55, 55] })).toEqual([]);
  });

  it('CAUSE-2 it is mild outside', () => {
    expect(tell({ outdoor: 12 })).toEqual([{ kind: 'mild', outdoor: 12 }]);
    expect(kinds({ outdoor: 9.9 })).toEqual([]);
    expect(kinds({ outdoor: 49, unit: '°F' })).toEqual([]);
    expect(kinds({ outdoor: 51, unit: '°F' })).toEqual(['mild']);
  });

  it('CAUSE-2 hot water came directly before', () => {
    expect(kinds({ dhw: 12 })).toEqual(['dhw']);
    expect(kinds({ dhw: 16 })).toEqual([]);
  });

  it('CAUSE-2 all pauses have the same length', () => {
    expect(tell({ pauses: [8, 8, 7.5, 7.5] })).toEqual([{ kind: 'wait', minutes: 8 }]);
    expect(kinds({ pauses: [8, 8, 8, 6] })).toEqual([]);
    // So short that it can also be the way a boiler regulates.
    expect(kinds({ pauses: [1, 1, 1, 1] })).toEqual([]);
  });

  it('CAUSE-1 names several, the most likely one first', () => {
    const story = { dhw: 5, peaks: [55, 55, 55, 55, 55], outdoor: 11, pauses: [7, 7, 7, 7] };
    expect(kinds(story)).toEqual(['dhw', 'heat', 'mild', 'wait']);
  });
});

describe('loading what helps to explain', () => {
  const phase = { start: 100 * MINUTE, end: 1000 * MINUTE, count: 4, minutes: 3 };
  const NOW = 2000 * MINUTE;

  it('CAUSE-1 PERF-5 asks once for each phase, and again when it has gone on', async () => {
    const messages: Record<string, unknown>[] = [];
    const details = new Details({ flow: 'sensor.flow' });
    const load = (one = phase) =>
      details.load(
        async <T>(message: { type: string } & Record<string, unknown>) => {
          messages.push(message);
          return {
            'sensor.flow': [
              { s: '50', lu: 60 },
              { s: 'unknown', lu: 90 },
            ],
          } as T;
        },
        one,
        NOW,
      );
    expect(details.isMissing(phase, NOW)).toBe(true);
    const loading = load();
    expect(details.isMissing(phase, NOW)).toBe(false);
    expect(details.of(phase)).toBeNull();
    await loading;
    expect(details.of(phase)).toEqual({ ...NONE, flow: [{ at: MINUTE, value: 50 }] });
    // Only the last six hours of a long phase.
    expect(messages).toMatchObject([
      { start_time: '1970-01-01T10:40:00.000Z', entity_ids: ['sensor.flow'] },
    ]);
    const longer = { ...phase, count: 5 };
    expect(details.isMissing(longer, NOW)).toBe(true);
    // What is known stays until the answer is here.
    expect(details.of(longer)).not.toBeNull();
  });

  it('CAUSE-1 needs no request without entities', async () => {
    const details = new Details({});
    await details.load(() => Promise.reject(new Error('asked')), phase, NOW);
    expect(details.of(phase)).toEqual(NONE);
  });

  it('USE-5 tries again some minutes after it has failed', async () => {
    const details = new Details({ flow: 'sensor.flow' });
    await details.load(() => Promise.reject(new Error('no')), phase, NOW);
    expect(details.hasFailed(phase)).toBe(true);
    expect(details.isMissing(phase, NOW + 4 * MINUTE)).toBe(false);
    expect(details.isMissing(phase, NOW + 5 * MINUTE)).toBe(true);
  });
});
