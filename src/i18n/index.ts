import { createLocalizer, type Localizer, type Settings } from '../shared/localizer';
import de from './de.json';
import en from './en.json';

export type Key = keyof typeof en;
export type Texts = Localizer<Key>;

export const localizer = (wanted: string, settings?: Settings): Texts =>
  createLocalizer<Key>({ en, de }, wanted, settings);

/** "14 min" or "2 h 14 min", never decimal hours (I18N-3). */
export function formatLength({ t, number }: Texts, minutes: number): string {
  if (minutes > 0 && minutes < 0.5) return t('under_a_minute');
  const whole = Math.round(minutes);
  if (whole < 60) return t('minutes_value', { value: number(whole) });
  return t('duration', { hours: number(Math.floor(whole / 60)), minutes: whole % 60 });
}

/** Rounded down, so that a value just below a limit never looks as if it had reached it. */
const floor = (minutes: number): number =>
  minutes < 10 ? Math.floor(minutes * 10) / 10 : Math.floor(minutes);

export const formatMinutes = ({ number }: Texts, minutes: number): string => number(floor(minutes));

/** "1 minute", "8.4 minutes" */
export const writeMinutes = ({ plural }: Texts, minutes: number): string =>
  plural('minutes_long', floor(minutes));
