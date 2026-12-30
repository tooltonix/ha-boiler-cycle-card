/** Starts per day, and below them the minutes per start (PAST-1, PAST-2, PAST-5, PAST-6). */
import { css, html, nothing, svg, type TemplateResult } from 'lit';
import { formatLength, formatMinutes, type Texts } from './i18n';
import { perStart } from './model/days';
import { rateDay } from './model/rating';
import type { Amounts, Day, Thresholds } from './model/types';
import { hatch, renderSlider } from './shared/chart';

/** Heights in px: the names of the charts, the bars, and the labels at the bottom. */
const NAME = 26;
const STARTS = 110;
const MINUTES = 100;
const GAP = 20;
const LABELS = 24;

/** The next round number that is not smaller. */
export function roundUp(value: number): number {
  const steps = [5, 10, 20, 30, 40, 60, 80];
  for (let factor = 1; ; factor *= 10) {
    const step = steps.find((one) => one * factor >= value);
    if (step) return step * factor;
  }
}

export interface DaysOptions {
  i18n: Texts;
  days: Day[];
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
  const total = ({ starts }: Day): number => starts.all ?? starts.heating ?? 0;
  const shown = (day: Day): number | null =>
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
    if (day.starts.all === null && day.starts.heating === null) {
      const x = `${(index + 0.5) * slot}%`;
      return svg`<text x=${x} y=${starts(0) - 4} text-anchor="middle">–</text>
        <text x=${x} y=${minutes(0) - 4} text-anchor="middle">–</text>`;
    }
    const first = starts(day.starts[scope] ?? 0);
    const water = scope === 'heating' ? (day.starts.dhw ?? 0) : 0;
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

  // Every day of a week, otherwise the first, the last and one a week.
  const names = days.map((day, index) => {
    const week = count <= 7;
    const last = count - 1 - index;
    const between = index > 0 && last > 0;
    if (between && scale > 1.2 && !(week && index * 2 === count - 1)) return nothing;
    if (between && !week && (last % 7 > 0 || index < 5)) return nothing;
    const anchor = week ? 'middle' : index === 0 ? 'start' : last === 0 ? 'end' : 'middle';
    const x = anchor === 'start' ? 0 : anchor === 'end' ? 100 : (index + 0.5) * slot;
    // Noon, because midnight can be the day before in another time zone.
    const noon = (day.start + day.end) / 2;
    const text = i18n.date(
      noon,
      week ? { weekday: 'short' } : { day: 'numeric', month: 'numeric' },
    );
    return svg`<text x="${x}%" y=${HEIGHT - 6 * scale} text-anchor=${anchor}>${text}</text>`;
  });

  const title = scope === 'heating' ? 'minutes_per_start' : 'minutes_per_start_all';
  return html`<div class="legend">
      <span><i class="heating"></i>${t(scope)}</span>
      ${scope === 'heating' ? html`<span><i class="dhw"></i>${t('dhw')}</span>` : nothing}
    </div>
    <div class="days" style="grid-template-columns:${28 * scale}px minmax(0, 1fr)">
      <span class="name" aria-hidden="true">${t('starts_per_day')}</span>
      <span class="name" style="top:${SECOND - TOP}px" aria-hidden="true">${t(title)}</span>
      <svg class="scale" height=${HEIGHT} aria-hidden="true">
        ${labels([0, most / 2, most], starts)}
        ${labels([0, limits.long_burn, limits.short_burn, longest], minutes)}
      </svg>
      ${renderSlider({
        name: 'plot',
        id: 'days',
        label: `${t('starts_per_day')}, ${t(title)}`,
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
export function renderDaysTable(i18n: Texts, days: Day[], limits: Thresholds): TemplateResult {
  const { t, number } = i18n;
  const scope = scopeOf(days);
  const both = scope === 'heating';
  const cell = (value: number | null) => html`<td>${value === null ? '–' : number(value)}</td>`;
  return html`<table>
    <caption class="sr">
      ${t('past_days')}
    </caption>
    <thead>
      <tr>
        <th scope="col">${t('day')}</th>
        <th scope="col">${both ? t('heating') : t('starts')}</th>
        ${both ? html`<th scope="col">${t('dhw')}</th>` : nothing}
        <th scope="col">${t('per_start')}</th>
      </tr>
    </thead>
    <tbody>
      ${[...days].reverse().map((day) => {
        const value = rateDay(day, limits).level === null ? null : perStart(day, scope);
        const noon = (day.start + day.end) / 2;
        return html`<tr>
          <th scope="row">
            ${i18n.date(noon, { weekday: 'short', day: 'numeric', month: 'numeric' })}
          </th>
          ${cell(day.starts[scope])} ${both ? cell(day.starts.dhw) : nothing}
          <td>
            ${value === null ? '–' : t('minutes_value', { value: formatMinutes(i18n, value) })}
          </td>
        </tr>`;
      })}
    </tbody>
  </table>`;
}

/** The numbers of one day, for heating and hot water (PAST-3). */
export function renderDayNumbers(i18n: Texts, day: Day): TemplateResult {
  const { t, number } = i18n;
  const uses: (keyof Amounts)[] = day.starts.heating === null ? ['all'] : ['heating', 'dhw'];
  const row = (name: string, value: (use: keyof Amounts) => string | null) => html`<tr>
    <th scope="row">${name}</th>
    ${uses.map((use) => html`<td>${value(use) ?? '–'}</td>`)}
  </tr>`;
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
      ${row(t('burner_time'), (use) => {
        const value = day.minutes[use];
        return value === null ? null : formatLength(i18n, value);
      })}
      ${row(t('per_start'), (use) => {
        const value = day.complete ? perStart(day, use) : null;
        return value === null ? null : t('minutes_value', { value: formatMinutes(i18n, value) });
      })}
    </tbody>
  </table>`;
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
