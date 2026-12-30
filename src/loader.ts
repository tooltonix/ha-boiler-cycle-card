/** Loads what the card shows, and only when something is missing or old (PERF-5). */
import { wantedOf } from './facts';
import type { HomeAssistant, RegistryEntry } from './ha/types';
import { lastDays } from './model/calendar';
import type { CalendarDay, Phase } from './model/types';
import { Details } from './sources/details';
import { findBoilers } from './sources/ems-esp';
import { withChosen } from './sources/manual';
import { Recorder } from './sources/recorder';
import { type Boiler, isEnough, type Role } from './sources/source';

/** Enough to compare 30 days with the 30 days before. Weeks and longer are loaded when needed. */
export const LOADED_DAYS = 61;
const PAUSE = 5 * 60_000;

export interface Choice {
  device: string | undefined;
  entities: Partial<Record<Role, string>>;
}

export class Loader {
  /** Null: not looked for yet. */
  boiler: Boiler | null = null;
  /** How many boilers there are to choose from. */
  count = 0;
  recorder = new Recorder({ states: [], counters: [], reference: undefined });
  details = new Details({});
  /** The last request failed. */
  failed = false;
  /** When all data were loaded for the last time. */
  loadedAt: number | null = null;

  private boilers: Boiler[] | null = null;
  private registry: unknown;
  private choice: Choice = { device: undefined, entities: {} };
  private wanted = '';
  private triedAt = Number.NEGATIVE_INFINITY;
  private today = '';
  private busy = false;
  /** Whether all days since the boiler was first recorded are wanted. */
  everything = false;

  constructor(private readonly changed: () => void) {}

  choose(choice: Choice): void {
    this.choice = choice;
    if (this.boilers) this.resolve(this.boilers);
  }

  /** Can be called as often as you like. */
  async refresh(hass: HomeAssistant, now: number, timeZone: string): Promise<void> {
    const days = lastDays(now, LOADED_DAYS, timeZone);
    const looked = this.boilers !== null && this.registry === hass.entities;
    const due = now - this.triedAt >= PAUSE;
    // After midnight, the old numbers would belong to the wrong day.
    const newDay = !this.failed && this.today !== '' && this.today !== days.at(-1)?.date;
    // A failed search waits like any other failed request.
    const more = this.everything && !this.recorder.loaded.everything;
    if (this.busy || !(due || newDay || ((!looked || more) && !this.failed))) return;
    const current = looked && !due && !newDay;
    this.busy = true;
    try {
      if (!looked) await this.look(hass);
      await this.load(hass, now, days, current);
    } catch {
      this.triedAt = now;
      this.failed = true;
    } finally {
      this.busy = false;
      this.changed();
    }
    // Somebody wanted all days while the last ones were on their way.
    if (this.everything && !this.recorder.loaded.everything && !this.failed) {
      await this.refresh(hass, now, timeZone);
    }
  }

  private async look(hass: HomeAssistant): Promise<void> {
    const entries = await hass.callWS<RegistryEntry[]>({ type: 'config/entity_registry/list' });
    this.registry = hass.entities;
    this.resolve(findBoilers(Array.isArray(entries) ? entries : []));
    this.changed();
  }

  /** History and statistics side by side. Each part appears as soon as it is there. */
  private async load(
    hass: HomeAssistant,
    now: number,
    days: CalendarDay[],
    /** The last days are here already, only the old ones are missing. */
    current: boolean,
  ): Promise<void> {
    const { recorder } = this;
    const callWS = hass.callWS.bind(hass);
    if (!current) this.triedAt = now;
    const parts = current
      ? []
      : [recorder.loadHistory(callWS, now), recorder.loadStatistics(callWS, days)];
    if (this.everything && !recorder.loaded.everything) {
      parts.push(recorder.loadEverything(callWS, now));
    }
    const results = await Promise.allSettled(parts.map((part) => part.then(() => this.changed())));
    // Meanwhile somebody has chosen another boiler.
    if (recorder !== this.recorder) return;
    this.failed = results.some(({ status }) => status === 'rejected');
    if (this.failed) this.triedAt = now;
    if (this.failed || current) return;
    this.loadedAt = now;
    this.today = days.at(-1)?.date ?? '';
  }

  /** Loads what helps to explain these phases, each only once (CAUSE). */
  async explain(hass: HomeAssistant, phases: Phase[], now: number): Promise<void> {
    const { details } = this;
    const missing = phases.filter((phase) => details.isMissing(phase, now));
    if (missing.length === 0) return;
    const callWS = hass.callWS.bind(hass);
    await Promise.all(missing.map((phase) => details.load(callWS, phase, now)));
    this.changed();
  }

  private resolve(boilers: Boiler[]): void {
    this.boilers = boilers;
    const { device, entities } = this.choice;
    const usable = boilers.filter(isEnough);
    const found = device
      ? boilers.find((boiler) => boiler.device === device)
      : (usable[0] ?? boilers[0]);
    this.count = device ? 1 : usable.length;
    this.boiler = withChosen(found, entities);
    const wanted = wantedOf(this.boiler.entities);
    const text = JSON.stringify(wanted);
    if (text === this.wanted) return;
    this.wanted = text;
    this.recorder = new Recorder(wanted);
    this.details = new Details(wanted.details);
    this.failed = false;
    this.loadedAt = null;
    this.today = '';
    this.triedAt = Number.NEGATIVE_INFINITY;
  }
}
