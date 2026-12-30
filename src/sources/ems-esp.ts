import type { RegistryEntry } from '../ha/types';
import type { Boiler, Role } from './source';

/** Short names of EMS-ESP, the current one first, then the one from before version 3.6.5. */
const NAMES: Record<Role, string[]> = {
  starts: ['burnstarts'],
  minutes: ['burnworkmin'],
  heating_starts: ['heatstarts'],
  heating_minutes: ['heatworkmin'],
  dhw_starts: ['dhw_starts', 'wwstarts'],
  dhw_minutes: ['dhw_workm', 'wwworkm'],
  burner: ['burngas'],
  dhw_active: ['tapwateractive'],
  power: ['curburnpow'],
  flow: ['curflowtemp'],
  flow_target: ['selflowtemp'],
  outdoor: [],
  gas: [],
};

const roles = new Map(
  Object.entries(NAMES).flatMap(([role, names]) =>
    names.map((name, age) => [name, { role: role as Role, age }] as const),
  ),
);

/** `boiler_<name>`, with the MQTT base in front if there are several gateways. */
const UNIQUE_ID = /^(?:(.+)_)?boiler_(.+)$/;

/** The boilers of EMS-ESP, found by unique ID because names and entity IDs can change (SRC-1). */
export function findBoilers(registry: RegistryEntry[]): Boiler[] {
  const boilers = new Map<string, Boiler>();
  const ages = new Map<string, number>();
  for (const { entity_id, unique_id, platform, device_id, disabled_by } of registry) {
    const [, base = '', name = ''] = (platform === 'mqtt' && UNIQUE_ID.exec(unique_id)) || [];
    const found = roles.get(name);
    if (!found) continue;
    const { role, age } = found;
    const id = device_id ?? base;
    const boiler = boilers.get(id) ?? { device: device_id ?? null, entities: {}, disabled: {} };
    boilers.set(id, boiler);
    if (disabled_by) {
      boiler.disabled[role] ??= entity_id;
      continue;
    }
    // After an update of EMS-ESP, entities with the older name can be left over.
    const key = `${id} ${role}`;
    if (age >= (ages.get(key) ?? Number.POSITIVE_INFINITY)) continue;
    ages.set(key, age);
    boiler.entities[role] = entity_id;
  }
  for (const { entities, disabled } of boilers.values()) {
    for (const role of Object.keys(entities) as Role[]) delete disabled[role];
  }
  return [...boilers.values()];
}
