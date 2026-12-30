import { type Burn, type BurnRecord, type Change, MINUTE, type Span } from './types';

interface Stretch extends Span {
  on: boolean | null;
}

/** Changes in any order → stretches with one state each, without holes from start to end. */
function stretches(changes: Change[], { start, end }: Span): Stretch[] {
  const sorted = [...changes].sort((a, b) => a.at - b.at);
  const result: Stretch[] = [{ start, end, on: null }];
  for (const { at, on } of sorted) {
    if (at >= end) break;
    const last = result.at(-1) as Stretch;
    if (last.on === on) continue;
    // The state from before the span counts from its beginning.
    if (at <= last.start) {
      last.on = on;
      const before = result.at(-2);
      if (before?.on === on) {
        before.end = last.end;
        result.pop();
      }
      continue;
    }
    last.end = at;
    result.push({ start: at, end, on });
  }
  return result;
}

const overlap = (a: Span, b: Span): number =>
  Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));

/** Turns the recorded changes of the burner into burns (NUM-7, NUM-9). */
export function readBurns(burner: Change[], dhw: Change[] | null, span: Span): BurnRecord {
  const parts = stretches(burner, span);
  const hotWater = stretches(dhw ?? [], span).filter(({ on }) => on);
  const burns: Burn[] = [];
  // Both lists are in order, so what ended before this burn is of no use for the next ones.
  let first = 0;
  const minutesOfWater = (part: Span): number => {
    while ((hotWater[first]?.end ?? part.end) <= part.start) first++;
    let sum = 0;
    for (let index = first; index < hotWater.length; index++) {
      const water = hotWater[index] as Span;
      if (water.start >= part.end) break;
      sum += overlap(part, water);
    }
    return sum;
  };
  parts.forEach((part, index) => {
    if (!part.on) return;
    const { start, end } = part;
    const next = parts[index + 1];
    burns.push({
      start,
      end,
      use: minutesOfWater(part) > (end - start) / 2 ? 'dhw' : 'heating',
      startKnown: parts[index - 1]?.on === false,
      endKnown: next?.on === false,
      running: next === undefined,
    });
  });
  const gaps = parts.filter(({ on }) => on === null).map(({ start, end }) => ({ start, end }));
  return { ...span, burns, split: dhw !== null, gaps };
}

export const lengthOf = ({ start, end }: Span): number => (end - start) / MINUTE;

/** Only a burn with a known start and end has a length that says something. */
export const isWhole = ({ startKnown, endKnown }: Burn): boolean => startKnown && endKnown;

/** The minutes without a flame before a burn. Null: not known. */
export function pauseBefore({ burns, gaps }: BurnRecord, index: number): number | null {
  const [before, burn] = [burns[index - 1], burns[index]];
  if (!before?.endKnown || !burn?.startKnown) return null;
  if (gaps.some(({ start }) => start >= before.end && start < burn.start)) return null;
  return (burn.start - before.end) / MINUTE;
}

/** The record between two times. Burns belong to the time in which they began. */
export function cutRecord(record: BurnRecord, { start, end }: Span): BurnRecord {
  return {
    start: Math.max(start, record.start),
    end: Math.min(end, record.end),
    burns: record.burns.filter((burn) => burn.start >= start && burn.start < end),
    split: record.split,
    gaps: record.gaps
      .filter((gap) => gap.end > start && gap.start < end)
      .map((gap) => ({ start: Math.max(gap.start, start), end: Math.min(gap.end, end) })),
  };
}

/** Everything that can be seen between two times, also a burn that began before. */
export function viewRecord(record: BurnRecord, span: Span): BurnRecord {
  return {
    ...cutRecord(record, span),
    burns: record.burns.filter((burn) => burn.end > span.start && burn.start < span.end),
  };
}

/** Median length of the burns for heating (NUM-6). */
export function medianLength({ burns }: BurnRecord): number | null {
  const lengths = burns
    .filter((burn) => burn.use === 'heating' && isWhole(burn))
    .map(lengthOf)
    .sort((a, b) => a - b);
  const middle = lengths.length / 2;
  const [low, high] = [lengths[Math.ceil(middle) - 1], lengths[Math.floor(middle)]];
  return low === undefined || high === undefined ? null : (low + high) / 2;
}
