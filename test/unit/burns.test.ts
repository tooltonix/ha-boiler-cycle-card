import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cutRecord, lengthOf, medianLength, pauseBefore, readBurns } from '../../src/model/burns';
import { findPhases } from '../../src/model/phases';
import { type Change, DEFAULT_THRESHOLDS, MINUTE } from '../../src/model/types';

/** Times in minutes, for short tests. */
const changes = (...list: [number, boolean | null][]): Change[] =>
  list.map(([at, on]) => ({ at: at * MINUTE, on }));
const span = (start: number, end: number) => ({ start: start * MINUTE, end: end * MINUTE });
/** Burns of the given lengths with the given pause between them. */
const row = (start: number, lengths: number[], pause: number): Change[] => {
  let at = start;
  return lengths.flatMap((length) => {
    const burn = changes([at, true], [at + length, false]);
    at += length + pause;
    return burn;
  });
};
const off = changes([0, false]);
const phases = (burner: Change[], dhw: Change[] = off, end = 600) =>
  findPhases(readBurns(burner, dhw, span(0, end)), DEFAULT_THRESHOLDS);

describe('burns', () => {
  it('NUM-1 reads burns with their length and the pause before', () => {
    const record = readBurns([...off, ...row(10, [5, 20], 7)], [], span(0, 60));
    expect(record.burns.map(lengthOf)).toEqual([5, 20]);
    expect(record.burns[0]).toMatchObject({ startKnown: true, endKnown: true, running: false });
    expect([pauseBefore(record, 0), pauseBefore(record, 1)]).toEqual([null, 7]);
    expect(record.gaps).toEqual([]);
  });

  it('NUM-9 marks a burn that was running when the data began', () => {
    // The first state can be older than the span.
    const { burns } = readBurns(changes([-30, true], [5, false]), [], span(0, 60));
    expect(burns).toMatchObject([{ start: 0, startKnown: false, endKnown: true }]);
  });

  it('NUM-9 marks burns next to a gap and never takes the gap as a pause', () => {
    const burner = changes([0, false], [10, true], [12, null], [20, true], [22, false]);
    const record = readBurns(burner, [], span(0, 60));
    expect(record.burns).toMatchObject([
      { startKnown: true, endKnown: false },
      { startKnown: false, endKnown: true },
    ]);
    expect(record.gaps).toEqual([span(12, 20)]);
    expect(pauseBefore(record, 1)).toBeNull();
    expect(medianLength(record)).toBeNull();
  });

  it('NUM-9 has no pause if the data were interrupted during it', () => {
    const interrupted = changes([10, null], [12, false]);
    const burner = [...off, ...row(5, [3], 0), ...interrupted, ...row(15, [3], 0)];
    expect(pauseBefore(readBurns(burner, [], span(0, 60)), 1)).toBeNull();
  });

  it('NOW-1 keeps the last burn open as long as the burner is on', () => {
    const { burns } = readBurns([...off, ...changes([50, true])], [], span(0, 60));
    expect(burns).toMatchObject([{ end: 60 * MINUTE, running: true, endKnown: false }]);
  });

  it('DAY-4 has a gap before the first known state', () => {
    expect(readBurns(changes([30, false]), [], span(0, 60)).gaps).toEqual([span(0, 30)]);
    expect(readBurns([], [], span(0, 60)).gaps).toEqual([span(0, 60)]);
  });

  it('NUM-7 counts a burn as hot water if that took more than half of it', () => {
    const burner = [...off, ...row(10, [10, 10], 10)];
    const dhw = changes([0, false], [15, true], [20, false], [34, true], [50, false]);
    const { burns } = readBurns(burner, dhw, span(0, 60));
    expect(burns.map(({ use }) => use)).toEqual(['heating', 'dhw']);
  });

  it('NUM-6 has a median that one long burn does not hide', () => {
    const record = readBurns([...off, ...row(10, [3, 60, 4], 5)], [], span(0, 200));
    expect(medianLength(record)).toBe(4);
    expect(medianLength(readBurns([...off, ...row(10, [3, 6], 5)], [], span(0, 60)))).toBe(4.5);
  });

  it('PAST-3 cuts out a day: burns belong to the day in which they began', () => {
    const record = readBurns([...off, ...row(10, [10, 10, 10], 20)], [], span(0, 100));
    const cut = cutRecord(record, span(15, 75));
    expect(cut.burns.map(({ start }) => start / MINUTE)).toEqual([40, 70]);
    expect(cutRecord(readBurns([], [], span(0, 100)), span(50, 200)).gaps).toEqual([span(50, 100)]);
  });

  it('is the same for any order of the messages, and burns never overlap', () => {
    const message = fc.record({
      at: fc.integer({ min: -100, max: 1100 }),
      on: fc.constantFrom(true, false, null),
    });
    const messages = fc.uniqueArray(message, { selector: ({ at }) => at, maxLength: 60 });
    fc.assert(
      fc.property(messages, messages, (burner, dhw) => {
        const all = { start: 0, end: 1000 };
        const record = readBurns(burner, dhw, all);
        expect(readBurns([...burner].reverse(), [...dhw].reverse(), all)).toEqual(record);
        const spans = [...record.burns, ...record.gaps].sort((a, b) => a.start - b.start);
        spans.forEach(({ start, end }, index) => {
          expect(start).toBeLessThan(end);
          expect(start).toBeGreaterThanOrEqual(spans[index - 1]?.end ?? 0);
          expect(end).toBeLessThanOrEqual(1000);
        });
      }),
    );
  });

  it('PERF-2 evaluates 10 days with 200 burns a day in under 100 ms', () => {
    const burner = [
      ...off,
      ...row(
        1,
        Array.from({ length: 2000 }, () => 3),
        4,
      ),
    ];
    const begin = performance.now();
    const record = readBurns(burner, burner, span(0, 14_400));
    findPhases(record, DEFAULT_THRESHOLDS);
    expect(performance.now() - begin).toBeLessThan(100);
    expect(record.burns).toHaveLength(2000);
  });
});

describe('cycling phases', () => {
  it('DAY-2 finds at least four short burns with short pauses', () => {
    expect(phases([...off, ...row(100, [3, 4, 3, 4], 8)])).toEqual([
      { ...span(100, 138), count: 4, minutes: 3.5 },
    ]);
    expect(phases([...off, ...row(100, [3, 4, 3], 8)])).toEqual([]);
  });

  it('DAY-2 ends a phase with a longer burn or a longer pause', () => {
    expect(phases([...off, ...row(100, [3, 3, 5, 3, 3], 8)])).toEqual([]);
    expect(phases([...off, ...row(100, [3, 3, 3, 3], 10)])).toEqual([]);
    const two = [...off, ...row(100, [3, 3, 3, 3], 5), ...row(200, [4, 4, 4, 4, 4], 5)];
    expect(phases(two).map(({ count }) => count)).toEqual([4, 5]);
  });

  it('RATE-4 ends a phase with hot water, which is never cycling', () => {
    const burner = [...off, ...row(100, [3, 3, 3, 3, 3], 5)];
    expect(phases(burner, changes([0, true]))).toEqual([]);
    expect(phases(burner, changes([0, false], [115, true], [120, false]))).toEqual([]);
  });

  it('NUM-9 does not count burns that are cut off or still running', () => {
    const running = [...off, ...row(100, [3, 3, 3], 5), ...changes([124, true])];
    expect(phases(running, off, 126)).toEqual([]);
    expect(phases([...changes([-1, true], [2, false]), ...row(7, [3, 3, 3], 5)])).toEqual([]);
  });
});
