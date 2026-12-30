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

export interface HomeAssistant {
  states: Record<string, HassEntity | undefined>;
  /** The entity registry as the frontend keeps it. Another object after every change. */
  entities?: unknown;
  config?: { time_zone?: string };
  language?: string;
  locale?: { language: string; time_format?: string; first_weekday?: string };
  callWS<T>(message: { type: string } & Record<string, unknown>): Promise<T>;
}
