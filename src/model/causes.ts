/** What a cycling phase probably came from (CAUSE). Every rule looks only at recorded data. */
import { isWhole, pauseBefore } from './burns';
import type { BurnRecord, Phase } from './types';

export interface Sample {
  at: number;
  value: number;
}

/** What was measured around a phase, oldest first. Empty: there is no entity for it. */
export interface Samples {
  flow: Sample[];
  flow_target: Sample[];
  power: Sample[];
  outdoor: Sample[];
}

export type Cause =
  /** Hot water came directly before. */
  | { kind: 'dhw' }
  /** The flow reached its target in so many of the burns. */
  | { kind: 'heat'; count: number; all: number; power: number | null }
  | { kind: 'mild'; outdoor: number }
  /** All pauses have about this length. */
  | { kind: 'wait'; minutes: number };

const MINUTE = 60_000;
/** The entities of one message do not change in the very same moment. */
const SECOND = 1000;
/** So long after hot water, the boiler is still hot. */
const STILL_HOT = 15;
/** The heat of a burn arrives at the sensor a bit later. */
const LATE = MINUTE;
/** Boilers stop a little below or above the target. */
const NEAR = { '°C': 1, '°F': 1.8 };
/** From here on, a home needs little heat. */
const MILD = { '°C': 10, '°F': 50 };
/** In so many of the burns, a rule must be true. */
const MOST = 0.75;
/** Fewer burns or pauses say nothing. */
const ENOUGH = 3;
/** Minutes between the shortest and the longest pause that still count as the same. */
const SAME = 1;

const median = (values: number[]): number | null =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? null;

/** The last value up to a time. */
const valueAt = (samples: Sample[], at: number): number | null =>
  samples.findLast((sample) => sample.at <= at)?.value ?? null;

/** The most likely one first. Empty: the data show no cause. */
export function findCauses(
  phase: Phase,
  record: BurnRecord,
  samples: Samples,
  unit: string | undefined,
): Cause[] {
  const degree = unit === '°F' ? '°F' : '°C';
  const causes: Cause[] = [];
  const first = record.burns.findIndex(({ start }) => start === phase.start);
  const burns = record.burns.filter(({ start, end }) => start >= phase.start && end <= phase.end);

  const rest = pauseBefore(record, first);
  const before = record.burns[first - 1];
  if (
    record.split &&
    before?.use === 'dhw' &&
    isWhole(before) &&
    rest !== null &&
    rest <= STILL_HOT
  )
    causes.push({ kind: 'dhw' });

  const reached = burns.flatMap(({ start, end }) => {
    const target = valueAt(samples.flow_target, end);
    const values = samples.flow
      .filter(({ at }) => at >= start - SECOND && at <= end + LATE)
      .map(({ value }) => value);
    return target === null || values.length === 0
      ? []
      : [Math.max(...values) >= target - NEAR[degree]];
  });
  const count = reached.filter(Boolean).length;
  if (reached.length >= ENOUGH && count >= reached.length * MOST) {
    // It falls to 0 a moment before the burner is off.
    const power = burns.flatMap(({ start, end }) => {
      const value = samples.power.findLast((one) => one.at <= end && one.value > 0);
      return value && value.at >= start - LATE ? [value.value] : [];
    });
    causes.push({ kind: 'heat', count, all: reached.length, power: median(power) });
  }

  const outdoor = median(burns.flatMap(({ start }) => valueAt(samples.outdoor, start) ?? []));
  if (outdoor !== null && outdoor >= MILD[degree]) causes.push({ kind: 'mild', outdoor });

  const pauses = burns
    .slice(1)
    .map(({ start }, index) => (start - (burns[index]?.end ?? 0)) / MINUTE);
  const usual = median(pauses);
  if (
    usual !== null &&
    pauses.length >= ENOUGH &&
    usual >= 2 &&
    Math.max(...pauses) - Math.min(...pauses) <= SAME
  )
    causes.push({ kind: 'wait', minutes: Math.round(usual) });
  return causes;
}
