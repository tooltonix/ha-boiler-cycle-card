/** Burns as bars on a time axis (DAY-1 to DAY-4). */
import { css, html, nothing, svg, type TemplateResult } from 'lit';
import { formatLength, type Texts, writeMinutes } from './i18n';
import { isWhole, lengthOf, pauseBefore } from './model/burns';
import { localHour } from './model/calendar';
import type { Cause } from './model/causes';
import type { Burn, BurnRecord, Phase, Span } from './model/types';
import { hatch, nearest, renderSlider } from './shared/chart';

const HOUR = 3_600_000;
/** Height of a row: the bars, and the labels below them. */
const BARS = 56;
const LABELS = 18;

/** With the day in front if it is not the same as today (DAY-2). */
export function clockTime(i18n: Texts, at: number, today: number): string {
  const time = i18n.time(at);
  return at < today ? i18n.t('yesterday_at', { time }) : time;
}

/** What was seen, for example "Right after hot water. Mild outside: 12 °C." */
export function describeCauses(
  i18n: Texts,
  causes: Cause[],
  units: { power: string; outdoor: string },
): string {
  const { t, number } = i18n;
  return causes
    .map((cause) => {
      switch (cause.kind) {
        case 'dhw':
          return t('cause_dhw');
        case 'heat': {
          const counts = { count: number(cause.count), all: number(cause.all) };
          return cause.power === null
            ? t('cause_heat', counts)
            : t('cause_heat_power', {
                ...counts,
                power: `${number(cause.power, 0)} ${units.power}`,
              });
        }
        case 'mild':
          return t('cause_mild', { temperature: `${number(cause.outdoor, 0)} ${units.outdoor}` });
        default:
          return t('cause_wait', { minutes: writeMinutes(i18n, cause.minutes) });
      }
    })
    .join(' ');
}

export const describePhase = (i18n: Texts, phase: Phase, today: number): string =>
  i18n.t('phase', {
    from: clockTime(i18n, phase.start, today),
    to: i18n.time(phase.end),
    count: i18n.number(phase.count),
    minutes: writeMinutes(i18n, phase.minutes),
  });

/** What a burn was for, if anything says so. */
const useOf = ({ t }: Texts, { split }: BurnRecord, { use }: Burn): string =>
  t(split ? use : 'burner_on');

/** Two lines: what it was for, when and how long. Then what was before. */
export function describeBurn(
  i18n: Texts,
  record: BurnRecord,
  index: number,
  today: number,
): [string, string] {
  const { t } = i18n;
  const burn = record.burns[index] as Burn;
  const pause = pauseBefore(record, index);
  const notes = [
    burn.running ? t('burn_running') : isWhole(burn) ? null : t('burn_cut'),
    pause === null ? null : t('pause', { length: formatLength(i18n, pause) }),
  ];
  return [
    t('burn', {
      use: useOf(i18n, record, burn),
      time: clockTime(i18n, burn.start, today),
      length: formatLength(i18n, lengthOf(burn)),
    }),
    notes.filter((note) => note !== null).join(', '),
  ];
}

export interface TimelineOptions {
  i18n: Texts;
  id: string;
  label: string;
  timeZone: string;
  span: Span;
  record: BurnRecord;
  phases: Phase[];
  /** Two rows of 12 hours. */
  narrow: boolean;
  /** How much larger than usual the text is (A11Y-13). */
  scale: number;
  /** Index of the chosen burn, and what to do with another one. Null: nothing to choose. */
  choice: { index: number; today: number; choose: (index: number) => void } | null;
}

export function renderTimeline(options: TimelineOptions): TemplateResult {
  const { i18n, id, record, span, phases, narrow, scale, choice } = options;
  const rowHeight = Math.round(BARS + LABELS * scale);
  const step = scale > 1.2 ? 6 : 3;
  const rows = narrow ? 2 : 1;
  const length = (span.end - span.start) / rows;
  const unknown = [...record.gaps];
  if (record.start > span.start) unknown.push({ start: span.start, end: record.start });
  if (record.end < span.end) unknown.push({ start: record.end, end: span.end });

  const row = (index: number) => {
    const start = span.start + index * length;
    const end = start + length;
    const at = (time: number): number => ((time - start) / length) * 100;
    /** Percent, so nothing has to be drawn again when the card gets wider. */
    const bar = (part: Span, y: number, height: number, name: string) => {
      const [from, to] = [Math.max(part.start, start), Math.min(part.end, end)];
      if (to <= from) return nothing;
      return svg`<rect class=${name} x="${at(from)}%" y=${y} height=${height}
        style="width:max(1.5px, ${at(to) - at(from)}%)"></rect>`;
    };
    const ticks: number[] = [];
    for (let time = Math.ceil(start / HOUR) * HOUR; time <= end; time += HOUR) {
      if (localHour(time, options.timeZone) % step === 0) ticks.push(time);
    }
    const edge = (narrow ? 6 : 3) * scale;
    const chosen = choice && record.burns[choice.index];
    return svg`<g transform="translate(0 ${index * rowHeight})">
      ${unknown.map((part) => bar(part, 12, 42, 'unknown'))}
      ${unknown.map((part) =>
        part.end > start && part.start < end
          ? svg`<rect x="${at(Math.max(part.start, start))}%" y="12" height="42"
              width="${at(Math.min(part.end, end)) - at(Math.max(part.start, start))}%"
              fill="url(#${id}-hatch)"></rect>`
          : nothing,
      )}
      <line class="axis" x1="0" x2="100%" y1="34" y2="34"></line>
      <line class="axis" x1="0" x2="100%" y1="54" y2="54"></line>
      ${ticks.map((time) => {
        const x = at(time);
        const anchor = x < edge ? 'start' : x > 100 - edge ? 'end' : 'middle';
        return svg`<line class="tick" x1="${x}%" x2="${x}%" y1="54" y2="58"></line>
          <text x="${x}%" y=${BARS + 14 * scale} text-anchor=${anchor}>${i18n.time(time)}</text>`;
      })}
      ${phases.map((phase) => bar(phase, 5, 5, 'phase'))}
      ${record.burns.map((burn) =>
        burn.use === 'dhw' ? bar(burn, 38, 16, 'dhw') : bar(burn, 14, 20, 'heating'),
      )}
      ${
        chosen && chosen.end > start && chosen.start < end
          ? svg`<rect class="chosen" y="12" height="42" rx="3"
              style="x:calc(${at(Math.max(chosen.start, start))}% - 3px);
                width:calc(max(1.5px, ${
                  at(Math.min(chosen.end, end)) - at(Math.max(chosen.start, start))
                }%) + 6px)"></rect>`
          : nothing
      }
    </g>`;
  };

  const content = svg`${hatch(`${id}-hatch`)}${Array.from({ length: rows }, (_, index) => row(index))}`;
  const height = rows * rowHeight;
  if (!choice || record.burns.length === 0) {
    return html`<svg class="timeline" role="img" aria-label=${options.label} height=${height}>
      ${content}
    </svg>`;
  }
  return renderSlider({
    name: 'timeline',
    id,
    label: options.label,
    height,
    index: choice.index,
    count: record.burns.length,
    text: describeBurn(i18n, record, choice.index, choice.today).join(', '),
    choose: choice.choose,
    pick: (x, y) => {
      const line = Math.min(rows - 1, Math.max(0, Math.floor(y * rows)));
      const time = span.start + (line + x) * length;
      return nearest(record.burns, ({ start, end }) =>
        time < start ? start - time : Math.max(0, time - end),
      );
    },
    content,
  });
}

/** The same burns as a table, the newest first (A11Y-18). */
export function renderBurnsTable(
  i18n: Texts,
  record: BurnRecord,
  today: number,
  label: string,
): TemplateResult {
  const { t } = i18n;
  return html`<div class="scroll" tabindex="0" role="region" aria-label=${label} data-focus="table">
    <table>
      <thead>
        <tr>
          <th scope="col">${t('start')}</th>
          <th scope="col">${t('used_for')}</th>
          <th scope="col">${t('length')}</th>
        </tr>
      </thead>
      <tbody>
        ${[...record.burns].reverse().map(
          (burn) => html`<tr>
            <th scope="row">${clockTime(i18n, burn.start, today)}</th>
            <td>${useOf(i18n, record, burn)}</td>
            <td>
              ${
                burn.running
                  ? t('burn_running')
                  : isWhole(burn)
                    ? formatLength(i18n, lengthOf(burn))
                    : '–'
              }
            </td>
          </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
}

export const timelineStyles = css`
  .axis {
    stroke: var(--bc-line);
  }
  .tick {
    stroke: var(--bc-edge);
  }
  .heating {
    fill: var(--bc-heating);
  }
  .dhw {
    fill: var(--bc-dhw);
  }
  .phase {
    fill: var(--bc-bad);
  }
  .unknown {
    fill: none;
    stroke: var(--bc-edge);
    stroke-dasharray: 2 3;
  }
  .chosen {
    fill: none;
    stroke: var(--primary-text-color, #212121);
    stroke-width: 2;
  }
`;
