/** The few Home Assistant types the card needs. */

export interface HassEntity {
  state: string;
  attributes: Record<string, unknown>;
  /** ISO time of the last change of the state. */
  last_changed?: string;
}

/** An entry of `config/entity_registry/list`, which every user may call. */
export interface RegistryEntry {
  entity_id: string;
  unique_id: string;
  platform: string;
  device_id?: string | null;
  disabled_by?: string | null;
}
