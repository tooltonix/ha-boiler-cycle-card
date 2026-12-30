import type { Boiler, Role } from './source';

/** Entities chosen by hand win over those that were found (SRC-3). */
export function withChosen(
  boiler: Boiler | undefined,
  chosen: Partial<Record<Role, string>>,
): Boiler {
  const disabled = { ...boiler?.disabled };
  for (const role of Object.keys(chosen) as Role[]) delete disabled[role];
  return {
    device: boiler?.device ?? null,
    entities: { ...boiler?.entities, ...chosen },
    disabled,
  };
}
