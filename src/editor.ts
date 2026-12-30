import { RANGES } from './config';
import { type Key, localizer } from './i18n';
import { DEFAULT_THRESHOLDS } from './model/types';
import { ROLES, type Role } from './sources/source';

const BINARY: Role[] = ['burner', 'dhw_active'];

/** Schema for the built-in form of the visual editor. */
export function configForm(language: string) {
  const { t, number } = localizer(language);
  const minutes = (name: keyof typeof DEFAULT_THRESHOLDS) => ({
    name,
    default: DEFAULT_THRESHOLDS[name],
    selector: { number: { min: 1, max: 120, step: 0.5, mode: 'box' } },
  });
  return {
    schema: [
      { name: 'title', selector: { text: {} } },
      {
        name: 'range',
        default: '7',
        selector: {
          select: {
            mode: 'dropdown',
            options: RANGES.map((days) => ({
              value: String(days),
              label: t('range', { count: number(days) }),
            })),
          },
        },
      },
      { name: 'change', selector: { date: {} } },
      { name: 'device', selector: { device: { filter: { integration: 'mqtt' } } } },
      {
        // Not `expandable`: an open one refers to an element that does not exist (aria-controls).
        type: 'grid',
        name: 'thresholds',
        schema: [minutes('long_burn'), minutes('short_burn'), minutes('short_pause')],
      },
      {
        type: 'grid',
        name: 'entities',
        schema: ROLES.map((role) => ({
          name: role,
          selector: {
            entity: {
              filter:
                role === 'gas'
                  ? { domain: 'sensor', device_class: 'gas' }
                  : { domain: BINARY.includes(role) ? 'binary_sensor' : 'sensor' },
            },
          },
        })),
      },
      {
        name: 'language',
        selector: {
          select: {
            mode: 'dropdown',
            options: [
              { value: 'en', label: 'English' },
              { value: 'de', label: 'Deutsch' },
            ],
          },
        },
      },
    ],
    computeLabel: ({ name }: { name: string }) =>
      t((ROLES.some((role) => role === name) ? `role_${name}` : `editor_${name}`) as Key),
    // The device field of Home Assistant shows its label to screen readers only (A11Y-20).
    computeHelper: ({ name }: { name: string }) =>
      name === 'device' ? t('editor_device_help') : undefined,
  };
}
