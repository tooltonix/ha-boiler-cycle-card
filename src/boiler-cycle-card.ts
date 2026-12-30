import { html, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { type CardConfig, pageLanguage, parseConfig, RANGES, type Range } from './config';
import { daysStyles, renderDayNumbers, renderDaysChart, renderDaysTable } from './days-chart';
import { configForm } from './editor';
import {
  goneSince,
  hasCounter,
  type Now,
  noteStates,
  readDays,
  readNow,
  readRecord,
  withoutStatistics,
} from './facts';
import type { HassEntity, HomeAssistant } from './ha/types';
import { formatMinutes, type Key, localizer, type Texts, writeMinutes } from './i18n';
import { LOADED_DAYS, Loader } from './loader';
import { cutRecord, medianLength, viewRecord } from './model/burns';
import { lastDays } from './model/calendar';
import { missedStarts } from './model/days';
import { findPhases } from './model/phases';
import { headline, type Rating, rateDay } from './model/rating';
import type { BurnRecord, Day, Span } from './model/types';
import { Announcer } from './shared/announcer';
import { baseStyles } from './shared/base-styles';
import { chartStyles } from './shared/chart';
import { FocusKeeper } from './shared/focus';
import { HISTORY_DAYS, readNumber } from './sources/recorder';
import { isEnough, ROLES, type Role } from './sources/source';
import { cardStyles } from './styles';
import {
  clockTime,
  describeBurn,
  describePhase,
  renderBurnsTable,
  renderTimeline,
  timelineStyles,
} from './timeline';

const DAY = 86_400_000;
/** How often the time on the card moves on. */
const TICK = 30_000;
/** Below it, the timeline has two rows (DAY-1). */
const NARROW = 560;
/** From here on, chart and numbers of a day are side by side, see the styles. */
const WIDE = 640;
const PADDING = 32;
/** The usual height of the element that shows how large the text is, see the styles. */
const PROBE = 20;

const LEVEL_ICONS = {
  long: 'mdi:check-circle',
  rather_short: 'mdi:alert',
  short_cycling: 'mdi:alert-circle',
  none: 'mdi:help-circle-outline',
};
/** Without these, the numbers get worse. All others only add a line. */
const IMPORTANT: Role[] = ROLES.filter(
  (role) => role !== 'power' && role !== 'flow' && role !== 'flow_target',
);

const icon = (name: string) => html`<ha-icon .icon=${name} aria-hidden="true"></ha-icon>`;

export class BoilerCycleCard extends LitElement {
  static override properties = {
    hass: { attribute: false },
    preview: { attribute: false },
    revision: { state: true },
  };

  declare hass: HomeAssistant | undefined;
  /** Set by Home Assistant while the dashboard is edited. */
  declare preview: boolean | undefined;
  declare revision: number;

  private config: CardConfig = parseConfig({});
  private i18n: Texts = localizer('en');
  private readonly loader = new Loader(() => this.changed());
  private range: Range = 7;
  /** The date of the chosen day. Null: today. */
  private day: string | null = null;
  /** When the chosen burn began. Null: the newest one. */
  private burn: number | null = null;
  private help = false;
  private burnsTable = false;
  private daysTable = false;
  private width = 0;
  /** 2 if the user has doubled the text. */
  private scale = 1;

  private now = 0;
  private days: Day[] | null = null;
  private record: BurnRecord | null = null;
  private gone: { since: number | null } | null = null;
  private wasFailed = false;

  private visible = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly announcer = new Announcer(() => this.changed());
  private readonly focusKeeper = new FocusKeeper(() => this.shadowRoot);
  private readonly sizes = new ResizeObserver((entries) => {
    const before = this.sizeKey;
    for (const { target, contentRect } of entries) {
      if (target === this) this.width = contentRect.width - PADDING;
      else this.scale = Math.max(1, Math.round((contentRect.height / PROBE) * 10) / 10);
    }
    // Not at once: drawing while sizes are measured makes the browser complain.
    if (this.sizeKey !== before) requestAnimationFrame(() => this.changed());
  });
  private readonly sight = new IntersectionObserver((entries) => {
    this.visible = entries.at(-1)?.isIntersecting ?? false;
    this.tick();
  });
  private readonly onVisibility = (): void => this.tick();

  constructor() {
    super();
    this.revision = 0;
  }

  setConfig(config: unknown): void {
    const next = parseConfig(config);
    // While editing, every letter of the title arrives here. The chosen range must survive it.
    if (next.range !== this.config.range || !this.hasUpdated) this.range = next.range;
    this.config = next;
    this.loader.choose({ device: next.device, entities: next.entities });
    this.changed();
    this.tick();
  }

  getCardSize(): number {
    return 14;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: 'auto' };
  }

  static getStubConfig(): Record<string, unknown> {
    return {};
  }

  static getConfigForm() {
    return configForm(pageLanguage());
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.sizes.observe(this);
    this.sight.observe(this);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.timer = setInterval(() => this.tick(), TICK);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sizes.disconnect();
    this.sight.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    clearInterval(this.timer);
    this.visible = false;
    this.announcer.stop();
  }

  /** Not `layout`: Home Assistant sets that on every card. */
  private get sizeKey(): string {
    return `${this.width < NARROW} ${this.width < WIDE} ${this.scale}`;
  }

  private changed(): void {
    this.revision++;
  }

  private get timeZone(): string {
    return (
      this.hass?.config?.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC'
    );
  }

  /** Moves the time on and asks for new data, but only while somebody can see the card. */
  private tick(): void {
    if (!this.hass || !this.visible || document.hidden) return;
    this.changed();
    void this.loader.refresh(this.hass, Date.now(), this.timeZone);
  }

  protected override shouldUpdate(changed: PropertyValues): boolean {
    if (changed.has('revision') || changed.has('preview')) return true;
    const before = changed.get('hass') as HomeAssistant | undefined;
    const after = this.hass;
    if (!before || !after) return true;
    return (
      before.entities !== after.entities ||
      before.language !== after.language ||
      before.locale !== after.locale ||
      before.config?.time_zone !== after.config?.time_zone ||
      Object.values(this.loader.boiler?.entities ?? {}).some(
        (id) => before.states[id] !== after.states[id],
      )
    );
  }

  protected override willUpdate(changed: PropertyValues): void {
    const { hass, loader } = this;
    if (!hass) return;
    this.focusKeeper.remember();
    this.i18n = localizer(this.config.language ?? hass.locale?.language ?? hass.language ?? 'en', {
      timeFormat: hass.locale?.time_format,
      timeZone: this.timeZone,
    });
    this.now = Date.now();
    const before = changed.get('hass') as HomeAssistant | undefined;
    // The first states, or an entity that was added or enabled.
    if (changed.has('hass') && before?.entities !== hass.entities)
      queueMicrotask(() => this.tick());
    const { boiler, recorder } = loader;
    if (!boiler) {
      this.sayChanges(null);
      return;
    }
    const { entities } = boiler;
    noteStates(entities, recorder, hass.states);
    this.record = readRecord(entities, recorder, this.now);
    const days = lastDays(this.now, LOADED_DAYS, this.timeZone);
    this.days = readDays(entities, recorder, hass.states, this.record, days, this.now);
    this.sayChanges(isEnough(boiler) ? goneSince(entities, hass.states) : null);
  }

  /** What screen readers hear without a change of the focus (A11Y-16). Never live values. */
  private sayChanges(gone: { since: number | null } | null): void {
    const { failed, loadedAt } = this.loader;
    const { t } = this.i18n;
    if (gone && !this.gone) this.announcer.say(this.goneText(gone.since));
    else if (!gone && this.gone) this.announcer.say(t('back'));
    else if (failed && !this.wasFailed) this.announcer.say(this.failedText(loadedAt));
    else if (!failed && this.wasFailed && loadedAt !== null) this.announcer.say(t('loaded'));
    this.gone = gone;
    // While the first data are loading again, nothing is solved yet.
    if (failed || loadedAt !== null) this.wasFailed = failed;
  }

  protected override updated(): void {
    const probe = this.shadowRoot?.querySelector('.probe');
    // Observing it again and again does no harm: the same element counts once.
    if (probe && this.isConnected) this.sizes.observe(probe);
    this.focusKeeper.restore();
  }

  private goneText(since: number | null): string {
    const { t, dateTime } = this.i18n;
    return since === null ? t('gone_unknown') : t('gone', { time: dateTime(since) });
  }

  private failedText(loadedAt: number | null): string {
    const { t, dateTime } = this.i18n;
    return loadedAt === null ? t('failed') : t('failed_old', { time: dateTime(loadedAt) });
  }

  private message(kind: 'info' | 'warn', text: string) {
    return html`<p class="message ${kind}">
      ${icon(kind === 'warn' ? 'mdi:alert' : 'mdi:information-outline')}<span>${text}</span>
    </p>`;
  }

  private names(roles: Role[]): string {
    return this.i18n.list(roles.map((role) => this.i18n.t(`role_${role}`)));
  }

  private get limits() {
    return this.config.thresholds;
  }

  private get today(): Day | undefined {
    return this.days?.at(-1);
  }

  /** "Today", "Yesterday", or the name of the day. */
  private dayName(day: Day): string {
    if (day.today) return this.i18n.t('today');
    if (day.date === this.days?.at(-2)?.date) return this.i18n.t('yesterday');
    return this.i18n.date((day.start + day.end) / 2, { weekday: 'long' });
  }

  private longDate(day: Day): string {
    return this.i18n.date((day.start + day.end) / 2, { day: 'numeric', month: 'long' });
  }

  /** The history has the whole day, or today up to now. */
  private hasHistory(day: Day): boolean {
    return this.record !== null && this.record.start <= day.start;
  }

  private phasesOf(day: Day): number {
    if (!this.record || !this.hasHistory(day)) return 0;
    return findPhases(cutRecord(this.record, day), this.limits).length;
  }

  private levelText({ level, reason }: Rating): string {
    const { t } = this.i18n;
    if (level !== null) return t(`level_${level}`);
    return `${t('level_none')}: ${t(`reason_${reason ?? 'no_data'}`)}`;
  }

  /** The numbers behind a rating, for example "Today: 24 starts for heating, 14 minutes each". */
  private summary(day: Day, { starts, minutes, scope }: Rating): string | null {
    if (starts === null || minutes === null) return null;
    return this.i18n.plural(scope === 'heating' ? 'summary_heating' : 'summary_all', starts, {
      day: this.dayName(day),
      minutes: writeMinutes(this.i18n, minutes),
    });
  }

  private verdict() {
    const { t, plural } = this.i18n;
    if (!this.days) return html`<div class="verdict none">${this.waiting()}</div>`;
    const top = headline(this.days, this.limits);
    if (!top) return nothing;
    const { day, rating } = top;
    const phases = this.phasesOf(day);
    const level = rating.level ?? 'none';
    return html`<div class="verdict ${level}">
      ${icon(LEVEL_ICONS[level])}
      <div>
        <strong>${t(`level_${level}`)}</strong>
        ${rating.reason ? html`<p>${this.dayName(day)}: ${t(`reason_${rating.reason}`)}</p>` : nothing}
        ${rating.level ? html`<p>${this.summary(day, rating)}</p>` : nothing}
        ${phases > 0 ? html`<p>${plural('phases', phases)}</p>` : nothing}
        ${rating.scope === 'all' && rating.level ? html`<p class="muted">${t('scope_all')}</p>` : nothing}
      </div>
    </div>`;
  }

  private waiting(high = false) {
    if (this.loader.failed) return nothing;
    return html`<p class="wait muted ${high ? 'high' : ''}">${this.i18n.t('loading')}</p>`;
  }

  private value(role: Role): string | null {
    const id = this.loader.boiler?.entities[role];
    const entity: HassEntity | undefined = id ? this.hass?.states[id] : undefined;
    const value = readNumber(entity?.state);
    if (value === null) return null;
    const unit = entity?.attributes?.unit_of_measurement;
    return `${this.i18n.number(value, 1)}${typeof unit === 'string' ? ` ${unit}` : ''}`;
  }

  private nowPart(now: Now) {
    const { i18n } = this;
    const { t } = i18n;
    const { doing, since } = now;
    const burning = doing !== 'off' && doing !== 'unknown';
    const names: Record<Now['doing'], Key> = {
      heating: 'heating',
      dhw: 'dhw',
      on: 'burner_on',
      off: 'burner_off',
      unknown: 'burner_unknown',
    };
    const midnight = this.today?.start ?? 0;
    const time =
      since === null
        ? null
        : since < midnight - DAY
          ? i18n.dateTime(since)
          : clockTime(i18n, since, midnight);
    const [power, flow, target] = [
      this.value('power'),
      this.value('flow'),
      this.value('flow_target'),
    ];
    return html`<div class="now ${burning ? 'burning' : ''}">
      ${icon(burning ? 'mdi:fire' : 'mdi:fire-off')}
      <div>
        <p><strong>${t(names[doing])}</strong> ${time === null ? nothing : t('since', { time })}</p>
        ${
          power === null || !burning
            ? nothing
            : html`<p class="muted">${t('power', { value: power })}</p>`
        }
        ${
          flow === null
            ? nothing
            : html`<p class="muted">
                ${target === null ? t('flow', { value: flow }) : t('flow_target', { value: flow, target })}
              </p>`
        }
      </div>
    </div>`;
  }

  private stepper(options: {
    name: string;
    labels: [string, string];
    index: number;
    count: number;
    choose: (index: number) => void;
    /** What was chosen, and more about it. */
    lines: [string | TemplateResult, string];
  }) {
    const { name, labels, index, count, choose } = options;
    const button = (by: -1 | 1) => {
      const target = index + by;
      const possible = target >= 0 && target < count;
      return html`<button
        type="button"
        data-focus="${name}-${by < 0 ? 'previous' : 'next'}"
        aria-label=${labels[by < 0 ? 0 : 1]}
        aria-disabled=${possible ? nothing : 'true'}
        @click=${() => possible && choose(target)}
      >
        ${icon(by < 0 ? 'mdi:chevron-left' : 'mdi:chevron-right')}
      </button>`;
    };
    return html`<div class="step">
      ${button(-1)}
      <div>
        <p>${options.lines[0]}</p>
        <p class="muted">${options.lines[1]}</p>
      </div>
      ${button(1)}
    </div>`;
  }

  private tableButton(name: 'burnsTable' | 'daysTable') {
    const { t } = this.i18n;
    return html`<button
      type="button"
      data-focus=${name}
      @click=${() => {
        this[name] = !this[name];
        this.changed();
      }}
    >
      ${icon(this[name] ? 'mdi:chart-bar' : 'mdi:table')}<span
        >${this[name] ? t('as_chart') : t('as_table')}</span
      >
    </button>`;
  }

  /** What the colours of the timeline mean. Marks that are not there need no explanation. */
  private timelineLegend(record: BurnRecord, phases: number, span: Span) {
    const { t } = this.i18n;
    const gaps =
      record.gaps.length > 0 ||
      record.start > span.start ||
      record.burns.some((b) => !b.endKnown && !b.running);
    return html`<div class="legend">
      <span><i class="heating"></i>${t(record.split ? 'heating' : 'burner_on')}</span>
      ${record.split ? html`<span><i class="dhw"></i>${t('dhw')}</span>` : nothing}
      ${phases > 0 ? html`<span><i class="phase"></i>${t('phase_legend')}</span>` : nothing}
      ${gaps ? html`<span><i class="gap"></i>${t('no_data_legend')}</span>` : nothing}
    </div>`;
  }

  private burnsSummary(record: BurnRecord, phases: number): string {
    const { t, plural } = this.i18n;
    if (record.burns.length === 0)
      return record.gaps.length > 0 ? t('no_data_legend') : t('no_burns');
    const burns = plural('burns', record.burns.length);
    return phases === 0 ? burns : `${burns}, ${plural('phases', phases)}`;
  }

  private lastDay() {
    const { i18n, now } = this;
    const { t } = i18n;
    const midnight = this.today?.start ?? lastDays(now, 1, this.timeZone)[0]?.start ?? 0;
    const head = html`<div class="bar"><h3>${t('last_24')}</h3></div>`;
    if (!this.record) return html`<section>${head}${this.waiting(true)}</section>`;
    const span: Span = { start: now - DAY, end: now };
    const record = viewRecord(this.record, span);
    const { burns } = record;
    const phases = findPhases(record, this.limits);
    const chosen = burns.findIndex(({ start }) => start === this.burn);
    const index = chosen < 0 ? burns.length - 1 : chosen;
    const choose = (target: number): void => {
      // The newest one stays the newest one when the next burn begins.
      this.burn = target === burns.length - 1 ? null : (burns[target]?.start ?? null);
      this.changed();
    };
    const summary = this.burnsSummary(record, phases.length);
    const chart = () => {
      const [line, more] =
        burns.length > 0 ? describeBurn(i18n, record, index, midnight) : ['', ''];
      return html`${this.timelineLegend(record, phases.length, span)}
      ${renderTimeline({
        i18n,
        id: 'burns',
        label: `${t('last_24')}: ${summary}`,
        timeZone: this.timeZone,
        span,
        record,
        phases,
        narrow: this.width < NARROW,
        scale: this.scale,
        choice: { index, today: midnight, choose },
      })}
      ${
        burns.length === 0
          ? nothing
          : this.stepper({
              name: 'burn',
              labels: [t('previous_burn'), t('next_burn')],
              index,
              count: burns.length,
              choose,
              lines: [html`<strong>${line}</strong>`, more],
            })
      }`;
    };
    return html`<section>
      ${head}
      <p class="muted">${summary}</p>
      ${this.burnsTable ? renderBurnsTable(i18n, record, midnight, t('last_24')) : chart()}
      ${
        phases.length === 0
          ? nothing
          : html`<ul class="phases">
              ${[...phases].reverse().map(
                (phase) => html`<li>
                  ${icon('mdi:alert-circle')}<span>${describePhase(i18n, phase, midnight)}</span>
                </li>`,
              )}
            </ul>`
      }
      ${burns.length === 0 ? nothing : html`<div class="actions">${this.tableButton('burnsTable')}</div>`}
    </section>`;
  }

  private chooseRange(range: Range): void {
    this.range = range;
    // Otherwise a day would be chosen that nobody can see.
    if (!this.days?.slice(-range).some(({ date }) => date === this.day)) this.day = null;
    this.announcer.say(this.daysSummary(this.days?.slice(-range) ?? []));
  }

  private daysSummary(days: Day[]): string {
    const { t, number, date } = this.i18n;
    const [first, last] = [days[0], days.at(-1)];
    const totals = days
      .filter(({ complete, today }) => complete && !today)
      .map(({ starts }) => starts.all ?? starts.heating ?? 0);
    if (!first || !last || totals.length === 0) return t('reason_no_data');
    const short = (day: Day) => date((day.start + day.end) / 2, { day: 'numeric', month: 'short' });
    return t('days_summary', {
      from: short(first),
      to: short(last),
      average: number(Math.round(totals.reduce((sum, one) => sum + one, 0) / totals.length)),
    });
  }

  private pastDays() {
    const { i18n, limits } = this;
    const { t, number } = i18n;
    const head = html`<div class="bar">
      <h3>${t('past_days')}</h3>
      <div class="switch" role="group" aria-label=${t('past_days')}>
        ${RANGES.map(
          (range) => html`<button
            type="button"
            data-focus="range-${range}"
            aria-pressed=${this.range === range}
            @click=${() => this.chooseRange(range)}
          >
            ${t('range', { count: number(range) })}
          </button>`,
        )}
      </div>
    </div>`;
    if (!this.days) return html`<section>${head}${this.waiting(true)}</section>`;
    const days = this.days.slice(-this.range);
    const found = days.findIndex(({ date }) => date === this.day);
    const index = found < 0 ? days.length - 1 : found;
    const day = days[index];
    if (!day) return nothing;
    const choose = (target: number): void => {
      this.day = target === days.length - 1 ? null : (days[target]?.date ?? null);
      this.changed();
    };
    const rating = rateDay(day, limits);
    const text = [
      `${this.dayName(day)}, ${this.longDate(day)}`,
      this.summary(day, rating),
      this.levelText(rating),
    ];
    return html`<section>
      ${head}
      <p class="muted">${this.daysSummary(days)}</p>
      <div class="past">
        <div>
          ${
            this.daysTable
              ? renderDaysTable(i18n, days, limits)
              : renderDaysChart({
                  i18n,
                  days,
                  limits,
                  chosen: index,
                  scale: this.scale,
                  choose,
                  text: text.filter((part) => part !== null).join('. '),
                })
          }
          <div class="actions">
            ${this.tableButton('daysTable')}
            <button
              type="button"
              data-focus="today"
              aria-disabled=${day.today ? 'true' : nothing}
              @click=${() => choose(days.length - 1)}
            >
              <span>${t('back_today')}</span>
            </button>
          </div>
        </div>
        <div class="details">${this.dayDetails(day, rating, index, days.length, choose)}</div>
      </div>
    </section>`;
  }

  private dayDetails(
    day: Day,
    rating: Rating,
    index: number,
    count: number,
    choose: (index: number) => void,
  ) {
    const { i18n, record } = this;
    const { t, plural } = i18n;
    const phases = this.phasesOf(day);
    const notes = [
      this.levelText(rating),
      day.today ? t('so_far') : null,
      phases > 0 ? plural('phases', phases) : null,
    ];
    const empty = day.starts.all === null && day.starts.heating === null;
    return html`${this.stepper({
      name: 'day',
      labels: [t('previous_day'), t('next_day')],
      index,
      count,
      choose,
      lines: [
        html`<strong>${this.dayName(day)}</strong>, ${this.longDate(day)}`,
        notes.filter((note) => note !== null).join(', '),
      ],
    })}
    ${empty ? nothing : renderDayNumbers(i18n, day)}
    ${record && this.hasHistory(day) ? this.dayHistory(day, record) : nothing}`;
  }

  /** What only the history knows about a day. */
  private dayHistory(day: Day, all: BurnRecord) {
    const { i18n } = this;
    const { t, plural } = i18n;
    const own = cutRecord(all, day);
    const median = medianLength(own);
    const missed = missedStarts(day, all) ?? 0;
    const words = [
      median === null
        ? null
        : t(all.split ? 'median' : 'median_all', { minutes: formatMinutes(i18n, median) }),
      missed > 0 ? plural('missed', missed) : null,
    ].filter((word) => word !== null);
    // The timeline of today is part of the last 24 hours.
    const view = day.today ? null : viewRecord(all, day);
    const phases = view ? findPhases(own, this.limits) : [];
    const label = t('timeline_of', { day: this.longDate(day) });
    return html`${words.length > 0 ? html`<p class="muted">${words.join(' ')}</p>` : nothing}
    ${
      view === null
        ? nothing
        : this.daysTable
          ? renderBurnsTable(i18n, own, day.start, label)
          : html`${renderTimeline({
              i18n,
              id: 'day-burns',
              label: `${label}: ${this.burnsSummary(own, phases.length)}`,
              timeZone: this.timeZone,
              span: day,
              record: view,
              phases,
              narrow: this.width < NARROW || this.width >= WIDE,
              scale: this.scale,
              choice: null,
            })}`
    }
    ${
      phases.length === 0
        ? nothing
        : html`<ul class="phases">
            ${[...phases].reverse().map(
              (phase) => html`<li>
                ${icon('mdi:alert-circle')}<span>${describePhase(i18n, phase, day.start)}</span>
              </li>`,
            )}
          </ul>`
    }`;
  }

  private helpText() {
    const { t, number } = this.i18n;
    const { short_burn, long_burn } = this.limits;
    return html`<div class="help" id="help">
      <p>${t('help_cycling')}</p>
      <p>${t('help_phase')}</p>
      <p>${t('help_limits', { short: number(short_burn), long: number(long_burn) })}</p>
      <p>${t('help_dhw')}</p>
    </div>`;
  }

  /** What could be better, with the step that fixes it. */
  private notes() {
    const { t, number } = this.i18n;
    const { boiler, count, recorder } = this.loader;
    if (!boiler) return nothing;
    const { entities, disabled } = boiler;
    const off = IMPORTANT.filter((role) => disabled[role]);
    const missing = withoutStatistics(entities, recorder);
    return html`
      ${count > 1 ? this.message('info', t('several', { count: number(count) })) : nothing}
      ${
        hasCounter(entities)
          ? nothing
          : this.message('info', t('no_counter', { days: number(HISTORY_DAYS) }))
      }
      ${off.length > 0 ? this.message('info', t('none_disabled', { names: this.names(off) })) : nothing}
      ${
        missing.length > 0
          ? this.message('info', t('no_statistics', { names: this.names(missing) }))
          : nothing
      }
    `;
  }

  /** For whoever edits the card: which entities it uses (SRC-4). */
  private found() {
    const { t } = this.i18n;
    const { boiler } = this.loader;
    if (!this.preview || !boiler) return nothing;
    return html`<section>
      <h3>${t('found_title')}</h3>
      <dl>
        ${ROLES.map(
          (role) => html`<dt>${t(`role_${role}`)}</dt>
            <dd class="muted">
              ${
                boiler.entities[role] ??
                (boiler.disabled[role] ? t('found_disabled') : t('found_missing'))
              }
            </dd>`,
        )}
      </dl>
    </section>`;
  }

  private content() {
    const { t } = this.i18n;
    const { boiler, failed, loadedAt } = this.loader;
    const failure = failed ? this.message('warn', this.failedText(loadedAt)) : nothing;
    if (!boiler) return html`${failure}${this.waiting(true)}`;
    if (!isEnough(boiler)) {
      const off = IMPORTANT.filter((role) => boiler.disabled[role]);
      return html`${failure}
        <div class="verdict none">
          ${icon(LEVEL_ICONS.none)}
          <div>
            <strong>${t('none_title')}</strong>
            <p>
              ${off.length > 0 ? t('none_disabled', { names: this.names(off) }) : t('none_help')}
            </p>
          </div>
        </div>
        ${this.found()}`;
    }
    const now = readNow(boiler.entities, this.hass?.states ?? {});
    return html`
      ${this.gone ? this.message('warn', this.goneText(this.gone.since)) : nothing} ${failure}
      <div class="top">${this.verdict()} ${now && !this.gone ? this.nowPart(now) : nothing}</div>
      ${boiler.entities.burner ? this.lastDay() : nothing} ${this.pastDays()} ${this.notes()}
      ${this.found()}
    `;
  }

  protected override render() {
    if (!this.hass) return nothing;
    const { i18n, help } = this;
    const { t } = i18n;
    return html`<ha-card lang=${i18n.language} dir="ltr">
      <header>
        <h2>${this.config.title ?? t('title')}</h2>
        <button
          type="button"
          data-focus="help"
          aria-label=${t('explain')}
          title=${t('explain')}
          aria-expanded=${help}
          @click=${() => {
            this.help = !help;
            this.changed();
          }}
        >
          ${icon('mdi:help-circle-outline')}
        </button>
      </header>
      <div class="probe" aria-hidden="true"></div>
      <div class="sr" role="status">${this.announcer.text}</div>
      ${help ? this.helpText() : nothing} ${this.content()}
    </ha-card>`;
  }

  static override styles = [baseStyles, chartStyles, timelineStyles, daysStyles, cardStyles];
}

if (!customElements.get('boiler-cycle-card')) {
  customElements.define('boiler-cycle-card', BoilerCycleCard);
  const registry = window as unknown as { customCards?: unknown[] };
  registry.customCards ??= [];
  registry.customCards.push({
    type: 'boiler-cycle-card',
    name: 'Boiler Cycle Card',
    // Read when the picker opens. The page has its language by then.
    get description() {
      return localizer(pageLanguage()).t('card_description');
    },
  });
}
