/** Plays an EMS-ESP gateway with an invented boiler: MQTT discovery and values in its format. */
import type { HomeAssistant } from './home-assistant';

const BASE = 'ems-esp';
const DATA = `${BASE}/boiler_data`;
const COUNTER = { stat_cla: 'total_increasing' };
const MINUTES = { ...COUNTER, unit_of_meas: 'min', dev_cla: 'duration' };
const DEGREES = { stat_cla: 'measurement', unit_of_meas: '°C', dev_cla: 'temperature' };

/** Short name in EMS-ESP → what the discovery says about it. */
const SENSORS = {
  burnstarts: { name: 'Burner starts', ...COUNTER },
  burnworkmin: { name: 'Total burner operating time', ...MINUTES },
  heatstarts: { name: 'Burner starts heating', ...COUNTER },
  heatworkmin: { name: 'Total heat operating time', ...MINUTES },
  dhw_starts: { name: 'dhw starts', ...COUNTER },
  dhw_workm: { name: 'dhw active time', ...MINUTES },
  curburnpow: { name: 'Burner current power', stat_cla: 'measurement', unit_of_meas: '%' },
  curflowtemp: { name: 'Current flow temperature', ...DEGREES },
  selflowtemp: { name: 'Selected flow temperature', ...DEGREES },
};
const SWITCHES = { burngas: 'Gas', tapwateractive: 'dhw active' };

export type Counter =
  'burnstarts' | 'burnworkmin' | 'heatstarts' | 'heatworkmin' | 'dhw_starts' | 'dhw_workm';
export const COUNTERS = Object.keys(SENSORS).slice(0, 6) as Counter[];
export type Values = Record<keyof typeof SENSORS, number> & {
  burngas: string;
  tapwateractive: string;
};

/** The burner is off, and has counted for years. */
export const START: Values = {
  burnstarts: 52_300,
  burnworkmin: 412_000,
  heatstarts: 48_100,
  heatworkmin: 376_000,
  dhw_starts: 4_200,
  dhw_workm: 36_000,
  curburnpow: 0,
  curflowtemp: 41.5,
  selflowtemp: 55,
  burngas: 'off',
  tapwateractive: 'off',
};

export class Gateway {
  private values = START;

  constructor(private readonly ha: HomeAssistant) {}

  async discover(): Promise<void> {
    const common = (short: string) => ({
      '~': BASE,
      uniq_id: `boiler_${short}`,
      stat_t: '~/boiler_data',
      val_tpl: `{{value_json['${short}'] if value_json['${short}'] is defined else None}}`,
      avty: [{ t: '~/status' }],
      dev: { name: 'EMS-ESP Boiler', ids: [`${BASE}-boiler`], mf: 'Invented', mdl: 'Test boiler' },
    });
    for (const [short, more] of Object.entries(SENSORS)) {
      await this.ha.publish(`homeassistant/sensor/${BASE}/boiler_${short}/config`, {
        ...common(short),
        ...more,
      });
    }
    for (const [short, name] of Object.entries(SWITCHES)) {
      await this.ha.publish(`homeassistant/binary_sensor/${BASE}/boiler_${short}/config`, {
        ...common(short),
        name,
        pl_on: 'on',
        pl_off: 'off',
      });
    }
    await this.connect(true);
  }

  connect(on: boolean): Promise<void> {
    return this.ha.publish(`${BASE}/status`, on ? 'online' : 'offline');
  }

  async send(changes: Partial<Values> = {}): Promise<void> {
    this.values = { ...this.values, ...changes };
    await this.ha.publish(DATA, this.values);
  }

  /** What Home Assistant calls the entity of a short name. */
  async entity(short: string): Promise<string> {
    const all = await this.ha.command<{ entity_id: string; unique_id: string }[]>({
      type: 'config/entity_registry/list',
    });
    const found = all.find(({ unique_id }) => unique_id === `boiler_${short}`);
    if (!found) throw new Error(`${short} was not discovered`);
    return found.entity_id;
  }
}
