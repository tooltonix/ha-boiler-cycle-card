/** Temperatures and power around cycling phases. Only for the phases that somebody looks at. */
import type { Sample, Samples } from '../model/causes';
import type { Phase, Span } from '../model/types';
import { type CallWS, readNumber } from './recorder';

export const DETAILS = ['flow', 'flow_target', 'power', 'outdoor'] as const;
export type DetailIds = Partial<Record<(typeof DETAILS)[number], string>>;

const MINUTE = 60_000;
/** Home Assistant writes with a delay, and heat arrives late. */
const AFTER = 2 * MINUTE;
/** A phase can last all day, but its last hours are enough. */
const LONGEST = 6 * 60 * MINUTE;
const RETRY = 5 * MINUTE;

interface Known {
  /** A phase that goes on gets more burns. */
  count: number;
  samples: Samples | null;
  failedAt: number | null;
}

const readSamples = (states: unknown): Sample[] =>
  (Array.isArray(states) ? states : []).flatMap(
    ({ s, lc, lu }: { s: string; lc?: number; lu: number }) => {
      const value = readNumber(s);
      const at = (lc ?? lu) * 1000;
      return value === null || !Number.isFinite(at) ? [] : [{ at, value }];
    },
  );

export class Details {
  /** By the beginning of the phase. */
  private readonly known = new Map<number, Known>();

  constructor(private readonly ids: DetailIds) {}

  /** Null: not here yet. */
  of(phase: Phase): Samples | null {
    return this.known.get(phase.start)?.samples ?? null;
  }

  hasFailed(phase: Phase): boolean {
    const known = this.known.get(phase.start);
    return known !== undefined && known.failedAt !== null && known.samples === null;
  }

  isMissing(phase: Phase, now: number): boolean {
    const known = this.known.get(phase.start);
    if (!known || known.count !== phase.count) return true;
    return known.failedAt !== null && now - known.failedAt >= RETRY;
  }

  async load(callWS: CallWS, phase: Phase, now: number): Promise<void> {
    const old = this.known.get(phase.start);
    const known: Known = { count: phase.count, samples: old?.samples ?? null, failedAt: null };
    this.known.set(phase.start, known);
    const ids = Object.values(this.ids);
    try {
      const answer = ids.length > 0 ? await this.ask(callWS, ids, phase, now) : {};
      const read = (role: (typeof DETAILS)[number]): Sample[] =>
        readSamples(answer[this.ids[role] ?? '']);
      known.samples = {
        flow: read('flow'),
        flow_target: read('flow_target'),
        power: read('power'),
        outdoor: read('outdoor'),
      };
    } catch {
      known.failedAt = now;
    }
  }

  private ask(callWS: CallWS, ids: string[], { start, end }: Span, now: number) {
    return callWS<Record<string, unknown>>({
      type: 'history/history_during_period',
      start_time: new Date(Math.max(start, end - LONGEST)).toISOString(),
      end_time: new Date(Math.min(end + AFTER, now)).toISOString(),
      entity_ids: ids,
      minimal_response: true,
      no_attributes: true,
      significant_changes_only: false,
    });
  }
}
