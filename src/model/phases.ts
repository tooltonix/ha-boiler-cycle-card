import { isWhole, lengthOf, pauseBefore } from './burns';
import type { Burn, BurnRecord, Phase, Thresholds } from './types';

/** So many short burns in a row are a cycling phase. */
export const PHASE_BURNS = 4;

/** Cycling phases, oldest first (DAY-2). A gap, hot water and a longer burn end a phase. */
export function findPhases(record: BurnRecord, limits: Thresholds): Phase[] {
  const phases: Phase[] = [];
  let run: Burn[] = [];
  const close = (): void => {
    const [first, last] = [run[0], run.at(-1)];
    if (first && last && run.length >= PHASE_BURNS) {
      phases.push({
        start: first.start,
        end: last.end,
        count: run.length,
        minutes: run.reduce((sum, burn) => sum + lengthOf(burn), 0) / run.length,
      });
    }
    run = [];
  };
  record.burns.forEach((burn, index) => {
    const pause = pauseBefore(record, index);
    if (pause === null || pause >= limits.short_pause) close();
    const short = burn.use === 'heating' && isWhole(burn) && lengthOf(burn) < limits.short_burn;
    if (short) run.push(burn);
    else close();
  });
  close();
  return phases;
}
