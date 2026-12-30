/** What an entity stands for. Only the sources know what it is called in an integration. */
export const ROLES = [
  'starts',
  'minutes',
  'heating_starts',
  'heating_minutes',
  'dhw_starts',
  'dhw_minutes',
  'burner',
  'dhw_active',
  'power',
  'flow',
  'flow_target',
  // Never found, only chosen. The sensor of a boiler is often missing or in the sun, and a boiler
  // only estimates its gas (GAS-3).
  'outdoor',
  'gas',
] as const;

export type Role = (typeof ROLES)[number];

export interface Boiler {
  /** Its device in Home Assistant. */
  device: string | null;
  entities: Partial<Record<Role, string>>;
  /** Found, but disabled in Home Assistant (SRC-9). */
  disabled: Partial<Record<Role, string>>;
}

/** What the card needs at least (SRC-4). */
export const isEnough = ({ entities }: Boiler): boolean =>
  Boolean(entities.starts || entities.heating_starts || entities.burner);
