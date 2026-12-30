/** Loads what the card shows, and only when something is missing or old (PERF-5). */
import { wantedOf } from './facts';
import type { HomeAssistant, RegistryEntry } from './ha/types';
import { lastDays } from './model/calendar';
import type { CalendarDay } from './model/types';
import { findBoilers } from './sources/ems-esp';
import { withChosen } from './sources/manual';
import { Recorder } from './sources/recorder';
import { type Boiler, isEnough, type Role } from './sources/source';

/** The longest range of the card. All ranges come from the same data, so choosing one is instant. */
export const LOADED_DAYS = 30;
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
    if (this.busy || !(due || newDay || (!looked && !this.failed))) return;
    this.busy = true;
    try {
      if (!looked) await this.look(hass);
      this.triedAt = now;
      await this.load(hass, now, days);
    } catch {
      this.triedAt = now;
      this.failed = true;
    } finally {
      this.busy = false;
      this.changed();
    }
  }

  private async look(hass: HomeAssistant): Promise<void> {
    const entries = await hass.callWS<RegistryEntry[]>({ type: 'config/entity_registry/list' });
    this.registry = hass.entities;
    this.resolve(findBoilers(Array.isArray(entries) ? entries : []));
    this.changed();
  }

  /** History and statistics side by side. Each part appears as soon as it is there. */
  private async load(hass: HomeAssistant, now: number, days: CalendarDay[]): Promise<void> {
    const { recorder } = this;
    const callWS = hass.callWS.bind(hass);
    const parts = [recorder.loadHistory(callWS, now), recorder.loadStatistics(callWS, days)];
    const results = await Promise.allSettled(parts.map((part) => part.then(() => this.changed())));
    // Meanwhile somebody has chosen another boiler.
    if (recorder !== this.recorder) return;
    this.failed = results.some(({ status }) => status === 'rejected');
    if (this.failed) return;
    this.loadedAt = now;
    this.today = days.at(-1)?.date ?? '';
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
    this.failed = false;
    this.loadedAt = null;
    this.today = '';
    this.triedAt = Number.NEGATIVE_INFINITY;
  }
}
