/** Two times side by side: one sentence and a table (COMP). */
import { html, nothing, type TemplateResult } from 'lit';
import { formatLength, type Texts, writeMinutes } from './i18n';
import { type Comparison, type Side, weatherDiffers } from './model/compare';

/** Less than this is no difference that anybody would notice. */
const SAME_STARTS = 0.5;
const SAME_MINUTES = 0.5;

/** Below this share, hot water and rounding explain a difference in gas. */
const SAME_GAS = 0.03;

/** Null: no gas meter or no outdoor sensor (GAS-2). */
function describeGas({ t, number }: Texts, { before, after }: Comparison): string | null {
  const [old, now] = [before.gas?.perDegreeDay, after.gas?.perDegreeDay];
  if (!old || !now) return null;
  const share = now / old - 1;
  if (Math.abs(share) < SAME_GAS) return t('gas_same');
  const percent = `${number(Math.round(Math.abs(share) * 100))} %`;
  return t(share < 0 ? 'gas_less' : 'gas_more', { percent });
}

/** Small amounts need more digits. */
export const formatGas = ({ number }: Texts, value: number, unit: string | undefined): string =>
  `${number(value, value < 10 ? 2 : 1)}${unit ? ` ${unit}` : ''}`;

/** For example "8 starts fewer per day, each 3.1 minutes longer". */
export function describeComparison(i18n: Texts, { before, after }: Comparison): string {
  const { t, plural } = i18n;
  const starts = after.startsPerDay - before.startsPerDay;
  const count = Math.round(Math.abs(starts));
  const first =
    Math.abs(starts) < SAME_STARTS
      ? t('compare_same')
      : plural(starts < 0 ? 'compare_fewer' : 'compare_more', count);
  if (after.minutesPerStart === null || before.minutesPerStart === null) return `${first}.`;
  const minutes = after.minutesPerStart - before.minutesPerStart;
  const second =
    Math.abs(minutes) < SAME_MINUTES
      ? t('compare_same_length')
      : t(minutes > 0 ? 'compare_longer' : 'compare_shorter', {
          minutes: writeMinutes(i18n, Math.round(Math.abs(minutes) * 10) / 10),
        });
  return `${first}, ${second}.`;
}

export function renderComparison(options: {
  i18n: Texts;
  comparison: Comparison;
  /** For example "Dec 16 to Dec 22". */
  name: (side: Side) => string;
  /** Of the outdoor temperature. */
  unit: string | undefined;
  gasUnit: string | undefined;
}): TemplateResult {
  const { i18n, comparison, name, unit, gasUnit } = options;
  const { t, number } = i18n;
  const { before, after, length, scope } = comparison;
  const row = (title: string, value: (side: Side) => string | null) => html`<tr>
    <th scope="row">${title}</th>
    <td>${value(before) ?? '–'}</td>
    <td>${value(after) ?? '–'}</td>
  </tr>`;
  const outdoor = before.outdoor !== null && after.outdoor !== null;
  const gasRow = (title: string, use: 'perDay' | 'perDegreeDay') =>
    before.gas?.[use] || after.gas?.[use]
      ? row(title, ({ gas }) => {
          const value = gas?.[use] ?? null;
          return value === null ? null : formatGas(i18n, value, gasUnit);
        })
      : nothing;
  const gas = describeGas(i18n, comparison);
  return html`<p><strong>${describeComparison(i18n, comparison)}</strong></p>
    ${gas === null ? nothing : html`<p><strong>${gas}</strong></p>`}
    ${
      outdoor && !weatherDiffers(comparison, unit)
        ? nothing
        : html`<p class="muted">${t(outdoor ? 'compare_weather' : 'compare_no_weather')}</p>`
    }
    <table>
      <thead>
        <tr>
          <td></td>
          <th scope="col">${name(before)}</th>
          <th scope="col">${name(after)}</th>
        </tr>
      </thead>
      <tbody>
        ${row(t('starts_per_day'), ({ startsPerDay }) => number(startsPerDay, 1))}
        ${row(t('per_start'), ({ minutesPerStart }) =>
          minutesPerStart === null
            ? null
            : // With a decimal, so that the difference in the sentence can be checked.
              t('minutes_value', { value: number(minutesPerStart, 1) }),
        )}
        ${row(t('burner_per_day'), ({ burnerPerDay }) =>
          burnerPerDay === null ? null : formatLength(i18n, burnerPerDay),
        )}
        ${gasRow(t('gas_per_day'), 'perDay')}
        ${gasRow(t('gas_per_degree_day'), 'perDegreeDay')}
        ${
          outdoor
            ? row(t('outdoor'), (side) => `${number(side.outdoor ?? 0, 1)} ${unit ?? '°C'}`)
            : nothing
        }
        ${row(t('days_counted'), ({ counted }) =>
          t('of', { count: number(counted), all: number(length) }),
        )}
      </tbody>
    </table>
    ${scope === 'heating' ? html`<p class="muted">${t(before.gas || after.gas ? 'compare_heating_gas' : 'compare_heating')}</p>` : nothing}`;
}
