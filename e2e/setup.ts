// Prepares a fresh Home Assistant: users, MQTT, a boiler with a past, the card and dashboards.
import { expect, test } from '@playwright/test';
import { lastDays } from '../src/model/calendar';
import { COUNTERS, type Counter, Gateway, START } from './gateway';
import { HomeAssistant, saveLogin } from './home-assistant';

// Only for the throwaway test instance.
const WORD = 'test-only-1234';
const HOUR = 3_600_000;

test('prepare Home Assistant', async ({ baseURL }) => {
  const url = baseURL as string;
  const ha = new HomeAssistant(url);
  const gateway = new Gateway(ha);

  await test.step('create the administrator', async () => {
    const status = () =>
      fetch(`${url}/api/onboarding`).then(
        (response) => response.status,
        () => 0,
      );
    await expect.poll(status, { timeout: 240_000, intervals: [2000] }).toBe(200);
    const { auth_code } = await ha.request<{ auth_code: string }>('/api/onboarding/users', {
      client_id: `${url}/`,
      name: 'Admin',
      username: 'admin',
      password: WORD,
      language: 'en',
    });
    saveLogin('admin', await ha.exchange(auth_code));
    await ha.request('/api/onboarding/core_config', {});
    await ha.request('/api/onboarding/analytics', {});
    await ha.request('/api/onboarding/integration', {
      client_id: `${url}/`,
      redirect_uri: `${url}/`,
    });
  });

  await test.step('create a user and a read-only user', async () => {
    for (const [role, group] of [
      ['user', 'system-users'],
      ['viewer', 'system-read-only'],
    ] as const) {
      const { user } = await ha.command<{ user: { id: string } }>({
        type: 'config/auth/create',
        name: role,
        group_ids: [group],
        local_only: false,
      });
      await ha.command({
        type: 'config/auth_provider/homeassistant/create',
        user_id: user.id,
        username: role,
        password: WORD,
      });
      saveLogin(role, await ha.login(role, WORD));
    }
  });

  await test.step('connect MQTT and let the gateway report a boiler', async () => {
    const flow = '/api/config/config_entries/flow';
    const { flow_id, data_schema } = await ha.request<{
      flow_id: string;
      data_schema: { name: string }[];
    }>(flow, { handler: 'mqtt' });
    // Newer versions have a group for everything else.
    const more = data_schema.some(({ name }) => name === 'other_settings');
    const end = await ha.request<{ type: string }>(`${flow}/${flow_id}`, {
      broker: 'mqtt',
      port: 1883,
      ...(more ? { other_settings: { set_client_cert: false, set_ca_cert: 'off' } } : {}),
    });
    expect(end).toMatchObject({ type: 'create_entry' });
    await gateway.discover();
    await expect(async () => {
      for (const short of [...COUNTERS, 'burngas']) await gateway.entity(short);
    }).toPass({ timeout: 30_000 });
    await gateway.send();
  });

  await test.step('give the boiler a past', async () => {
    const days = lastDays(Date.now(), 10, 'Europe/Berlin');
    const now = Math.floor(Date.now() / HOUR) * HOUR;
    for (const short of COUNTERS) {
      const added = past(short, days, now);
      // The sum ends at 0, because Home Assistant itself begins to count there.
      let left = -added.reduce((sum, { rise }) => sum + rise, 0);
      const stats = added.map(({ at, rise }) => {
        left += rise;
        return { start: new Date(at).toISOString(), state: START[short] + left, sum: left };
      });
      const inMinutes = short.includes('work');
      await ha.command({
        type: 'recorder/import_statistics',
        metadata: {
          source: 'recorder',
          statistic_id: await gateway.entity(short),
          name: null,
          has_mean: false,
          mean_type: 0,
          has_sum: true,
          unit_of_measurement: inMinutes ? 'min' : null,
          unit_class: inMinutes ? 'duration' : null,
        },
        stats,
      });
    }
  });

  await test.step('let the burner start twice for heating and once for hot water', async () => {
    const wait = () => new Promise((done) => setTimeout(done, 1500));
    for (const tapwateractive of ['off', 'on', 'off']) {
      await gateway.send({ burngas: 'on', tapwateractive, curburnpow: 40 });
      await wait();
      await gateway.send({ burngas: 'off', tapwateractive: 'off', curburnpow: 0 });
      await wait();
    }
  });

  await test.step('add the card and the dashboards', async () => {
    await ha.command({
      type: 'lovelace/resources/create',
      res_type: 'module',
      url: '/local/card/boiler-cycle-card.js',
    });
    const card = { type: 'custom:boiler-cycle-card' };
    for (const [url_path, cards] of [
      ['boiler-card', [card]],
      ['boiler-editor', []],
    ] as const) {
      await ha.command({
        type: 'lovelace/dashboards/create',
        url_path,
        title: url_path,
        mode: 'storage',
      });
      await ha.command({
        type: 'lovelace/config/save',
        url_path,
        config: { views: [{ title: 'Boiler', type: 'masonry', cards }] },
      });
    }
  });
});

/**
 * How much a counter rose in each hour until now. Every hour has one start for heating of 14 minutes;
 * on the day before yesterday it has two of 4 minutes each. Hot water runs at 7:00 for 10 minutes.
 */
function past(short: Counter, days: { start: number }[], now: number) {
  const [first, , before, yesterday, today] = [days[0], 0, days.at(-3), days.at(-2), days.at(-1)];
  const hours: { at: number; rise: number }[] = [];
  for (let at = first?.start ?? now; at < now; at += HOUR) {
    const short_cycling = before && yesterday && at >= before.start && at < yesterday.start;
    const day = days.findLast(({ start }) => start <= at) ?? today;
    const water = day && at - day.start === 7 * HOUR ? 1 : 0;
    const heating = short_cycling ? 2 : 1;
    const minutes = short_cycling ? 8 : 14;
    const rise = {
      burnstarts: heating + water,
      burnworkmin: minutes + water * 10,
      heatstarts: heating,
      heatworkmin: minutes,
      dhw_starts: water,
      dhw_workm: water * 10,
    }[short];
    hours.push({ at, rise });
  }
  return hours;
}
