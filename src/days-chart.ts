/** Starts per day, and below them the minutes per start (PAST-1, PAST-2, PAST-5, PAST-6). */
import { css, html, nothing, svg, type TemplateResult } from 'lit';
import { formatGas } from './comparison';
import { formatLength, formatMinutes, type Texts } from './i18n';
import { perStart } from './model/days';
import type { GasUse } from './model/gas';
import type { Period } from './model/periods';
import { rateDay } from './model/rating';
import type { Amounts, Day, Thresholds } from './model/types';
import { hatch, renderSlider } from './shared/chart';

/** Heights in px: the names of the charts, the bars, and the labels at the bottom. */
const NAME = 26;
const STARTS = 110;
const MINUTES = 100;
const GAP = 20;
const LABELS = 24;
const HALF_DAY = 43_200_000;

/** The next round number that is not smaller. */
export function roundUp(value: number): number {
  const steps = [5, 10, 20, 30, 40, 60, 80];
  for (let factor = 1; ; factor *= 10) {
    const step = steps.find((one) => one * factor >= value);
    if (step) return step * factor;
  }
}

/** A day, or a week, a month or a year. */
export type Item = Day | Period;
export const isPeriod = (item: Item): item is Period => 'unit' in item;

/** Of a longer time, the average per day: only that can be compared with a running one (PAST-4). */
const startsOf = (item: Item): Amounts => (isPeriod(item) ? item.perDay : item.starts);
/** An average has no digits that nobody can see. */
const rounded = (item: Item, value: number): number =>
  isPeriod(item) && value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;

export interface DaysOptions {
  i18n: Texts;
  days: Item[];
  limits: Thresholds;
  chosen: number;
  /** How much larger than usual the text is (A11Y-13). */
  scale: number;
  choose: (index: number) => void;
  /** The chosen day in words. */
  text: string;
}

/** Heating, or everything if the counters cannot tell it apart. */
export const scopeOf = (days: Day[]): keyof Amounts =>
  days.some(({ starts }) => starts.heating !== null) ? 'heating' : 'all';

export function renderDaysChart(options: DaysOptions): TemplateResult {
  const { i18n, days, limits, chosen, scale } = options;
  const TOP = Math.round(NAME * scale);
  const SECOND = Math.round(TOP + STARTS + GAP + NAME * scale);
  const HEIGHT = Math.round(SECOND + MINUTES + LABELS * scale);
  const { t, number } = i18n;
  const scope = scopeOf(days);
  const count = days.length;
  const total = (item: Item): number => startsOf(item).all ?? startsOf(item).heating ?? 0;
  const shown = (day: Item): number | null =>
    rateDay(day, limits).level === null ? null : perStart(day, scope);
  const most = roundUp(Math.max(10, ...days.map(total)));
  const longest = roundUp(Math.max(limits.long_burn * 1.5, ...days.map((day) => shown(day) ?? 0)));
  const starts = (value: number): number => TOP + STARTS - (value / most) * STARTS;
  const minutes = (value: number): number => SECOND + MINUTES - (value / longest) * MINUTES;

  const slot = 100 / count;
  /** Not wider than 24 px, with a gap of 2 px to the next one. */
  const place = (index: number): string =>
    `width:min(24px, calc(${slot}% - 2px));` +
    `x:calc(${(index + 0.5) * slot}% - min(12px, calc(${slot / 2}% - 1px)))`;
  const bar = (index: number, top: number, bottom: number, name: string) =>
    bottom - top < 0.5
      ? nothing
      : svg`<rect class=${name} y=${top} height=${bottom - top} rx="2" style=${place(index)}></rect>`;
  const line = (y: number, name = 'axis') =>
    svg`<line class=${name} x1="0" x2="100%" y1=${y} y2=${y}></line>`;
  /** The first and the last one, and those between them that have enough room. */
  const labels = (values: number[], place: (value: number) => number) => {
    const [first = 0, ...rest] = values;
    const last = rest.pop() ?? first;
    const room = 13 * scale;
    const kept = [place(first), place(last)];
    const middle = rest.filter((value) => {
      const y = place(value);
      if (kept.some((other) => Math.abs(other - y) < room)) return false;
      kept.push(y);
      return true;
    });
    return [first, ...middle, last].map(
      (value) =>
        svg`<text x="100%" y=${place(value) + 4 * scale} text-anchor="end">${number(value)}</text>`,
    );
  };

  const marks = days.map((day, index) => {
    const amounts = startsOf(day);
    if (amounts.all === null && amounts.heating === null) {
      const x = `${(index + 0.5) * slot}%`;
      return svg`<text x=${x} y=${starts(0) - 4} text-anchor="middle">–</text>
        <text x=${x} y=${minutes(0) - 4} text-anchor="middle">–</text>`;
    }
    const first = starts(amounts[scope] ?? 0);
    const water = scope === 'heating' ? (amounts.dhw ?? 0) : 0;
    const height = starts(0) - starts(water);
    const value = shown(day);
    return svg`
      ${
        day.complete || day.today
          ? nothing
          : svg`<rect class="gap" y=${TOP} height=${STARTS} fill="url(#days-hatch)"
              style=${place(index)}></rect>`
      }
      ${bar(index, first, starts(0), 'heating')}
      ${water > 0 ? bar(index, first - 2 - height, first - 2, 'dhw') : nothing}
      ${value === null ? nothing : bar(index, minutes(value), minutes(0), 'heating')}`;
  });

  const [some] = days;
  const unit = some && isPeriod(some) ? some.unit : 'day';
  // All names if there is room for them. Otherwise the first, the last and some between them.
  const all = count <= 7;
  const step = all ? 1 : unit === 'day' ? 7 : 3;
  const formats: Record<typeof unit, Intl.DateTimeFormatOptions> = {
    day: all ? { weekday: 'short' } : { day: 'numeric', month: 'numeric' },
    week: { day: 'numeric', month: 'numeric' },
    month: { month: 'short' },
    year: { year: 'numeric' },
  };
  const names = days.map((day, index) => {
    const last = count - 1 - index;
    if (index > 0 && last > 0) {
      if (scale > 1.2 ? !(all && index * 2 === count - 1) : last % step > 0) return nothing;
      if (index < step * 0.7) return nothing;
    }
    const anchor = all ? 'middle' : index === 0 ? 'start' : last === 0 ? 'end' : 'middle';
    const x = anchor === 'start' ? 0 : anchor === 'end' ? 100 : (index + 0.5) * slot;
    // Noon, because midnight can be the day before in another time zone.
    const text = i18n.date(day.start + HALF_DAY, formats[unit]);
    return svg`<text x="${x}%" y=${HEIGHT - 6 * scale} text-anchor=${anchor}>${text}</text>`;
  });

  const perDay = t(unit === 'day' ? 'starts_per_day' : 'per_day_average');
  const title = scope === 'heating' ? 'minutes_per_start' : 'minutes_per_start_all';
  return html`<div class="legend">
      <span><i class="heating"></i>${t(scope)}</span>
      ${scope === 'heating' ? html`<span><i class="dhw"></i>${t('dhw')}</span>` : nothing}
    </div>
    <div class="days" style="grid-template-columns:${28 * scale}px minmax(0, 1fr)">
      <span class="name" aria-hidden="true">${perDay}</span>
      <span class="name" style="top:${SECOND - TOP}px" aria-hidden="true">${t(title)}</span>
      <svg class="scale" height=${HEIGHT} aria-hidden="true">
        ${labels([0, most / 2, most], starts)}
        ${labels([0, limits.long_burn, limits.short_burn, longest], minutes)}
      </svg>
      ${renderSlider({
        name: 'plot',
        id: 'days',
        label: `${perDay}, ${t(title)}`,
        height: HEIGHT,
        index: chosen,
        count,
        text: options.text,
        choose: options.choose,
        pick: (x) => Math.min(count - 1, Math.max(0, Math.floor(x * count))),
        content: svg`${hatch('days-hatch')}
          <rect class="selected" x="${chosen * slot}%" width="${slot}%" y=${TOP - 6}
            height=${SECOND + MINUTES - TOP + 12} rx="4"></rect>
          ${[0, most / 2, most].map((value) => line(starts(value)))}
          ${[0, longest].map((value) => line(minutes(value)))}
          ${marks}
          ${line(minutes(limits.long_burn), 'limit')}${line(minutes(limits.short_burn), 'limit')}
          ${names}`,
      })}
    </div>
    <div class="legend">
      <span>${t('limit_long', { minutes: number(limits.long_burn) })}</span>
      <span>${t('limit_short', { minutes: number(limits.short_burn) })}</span>
    </div>`;
}

/** The same data as a table, the newest day first (PAST-5). */
export function renderDaysTable(
  i18n: Texts,
  days: Item[],
  limits: Thresholds,
  name: (item: Item) => string,
): TemplateResult {
  const { t, number } = i18n;
  const scope = scopeOf(days);
  const both = scope === 'heating';
  const periods = days.some(isPeriod);
  const cell = (item: Item, use: keyof Amounts) => {
    const value = startsOf(item)[use];
    return html`<td>${value === null ? '–' : number(rounded(item, value))}</td>`;
  };
  return html`<table>
    <caption class=${periods ? '' : 'sr'}>
      ${t(periods ? 'per_day_average' : 'past_days')}
    </caption>
    <thead>
      <tr>
        ${periods ? html`<td></td>` : html`<th scope="col">${t('day')}</th>`}
        <th scope="col">${both ? t('heating') : t('starts')}</th>
        ${both ? html`<th scope="col">${t('dhw')}</th>` : nothing}
        <th scope="col">${t('per_start')}</th>
      </tr>
    </thead>
    <tbody>
      ${[...days].reverse().map((day) => {
        const value = rateDay(day, limits).level === null ? null : perStart(day, scope);
        return html`<tr>
          <th scope="row">${name(day)}</th>
          ${cell(day, scope)} ${both ? cell(day, 'dhw') : nothing}
          <td>
            ${value === null ? '–' : t('minutes_value', { value: formatMinutes(i18n, value) })}
          </td>
        </tr>`;
      })}
    </tbody>
  </table>`;
}

/**
 * The numbers of one day, for heating and hot water (PAST-3). Gas has a table of its own, because
 * the meter does not know what the gas was for (GAS-1).
 */
export function renderDayNumbers(
  i18n: Texts,
  day: Item,
  gas: GasUse | null,
  gasUnit: string | undefined,
): TemplateResult {
  const { t, number } = i18n;
  const uses: (keyof Amounts)[] = day.starts.heating === null ? ['all'] : ['heating', 'dhw'];
  const row = (name: string, value: (use: keyof Amounts) => string | null) => html`<tr>
    <th scope="row">${name}</th>
    ${uses.map((use) => html`<td>${value(use) ?? '–'}</td>`)}
  </tr>`;
  const gasRow = (name: string, value: number | null | undefined) =>
    typeof value === 'number'
      ? html`<tr>
          <th scope="row">${name}</th>
          <td>${formatGas(i18n, value, gasUnit)}</td>
        </tr>`
      : nothing;
  return html`<table>
    <thead>
      <tr>
        <td></td>
        ${uses.map((use) => html`<th scope="col">${t(use)}</th>`)}
      </tr>
    </thead>
    <tbody>
      ${row(t('starts'), (use) => {
        const value = day.starts[use];
        return value === null ? null : number(value);
      })}
      ${
        isPeriod(day)
          ? row(t('starts_per_day'), (use) => {
              const value = day.perDay[use];
              return value === null ? null : number(rounded(day, value));
            })
          : nothing
      }
      ${row(t('burner_time'), (use) => {
        const value = day.minutes[use];
        return value === null ? null : formatLength(i18n, value);
      })}
      ${row(t('per_start'), (use) => {
        const value = day.complete ? perStart(day, use) : null;
        return value === null ? null : t('minutes_value', { value: formatMinutes(i18n, value) });
      })}
    </tbody>
    </table>
    ${
      gas === null
        ? nothing
        : html`<table>
            <thead>
              <tr>
                <td></td>
                <th scope="col">${uses.map((use) => t(use)).join(' + ')}</th>
              </tr>
            </thead>
            <tbody>
              ${gasRow(t('gas'), gas.total)}
              ${isPeriod(day) ? gasRow(t('gas_per_day'), gas.perDay) : nothing}
              ${gasRow(t('gas_per_degree_day'), gas.perDegreeDay)}
            </tbody>
          </table>`
    }`;
}

export const daysStyles = css`
  .days {
    position: relative;
    display: grid;
    column-gap: 6px;
  }
  .days .name {
    position: absolute;
    top: 0;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.25;
  }
  .limit {
    stroke: var(--primary-text-color, #212121);
    stroke-width: 1.5;
    stroke-dasharray: 6 4;
  }
  .selected {
    fill: var(--bc-tint);
    stroke: var(--bc-accent);
    stroke-width: 2;
  }
`;
