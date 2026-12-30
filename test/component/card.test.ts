import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoilerCycleCard } from '../../src/boiler-cycle-card';
import type { HomeAssistant } from '../../src/ha/types';
import { createHome, ENTITIES, GAS, type HomeOptions, OUTDOOR, SCENES } from '../fixtures/home';

const NOW = Date.parse('2026-01-15T14:00:00Z');
const MINUTE = 60_000;

let card: BoilerCycleCard;
let calls: { type: string }[];

async function settle(): Promise<void> {
  for (let n = 0; n < 6; n++) {
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
}
/** The browser reports sizes and visibility with the next frame. */
const frames = () =>
  new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

async function mount(
  more: Partial<HomeOptions> = {},
  config = {},
  width = 900,
  home = createHome({ now: NOW, ...more }),
): Promise<void> {
  calls = home.calls;
  card = document.createElement('boiler-cycle-card') as BoilerCycleCard;
  card.setConfig(config);
  card.hass = home.hass;
  const frame = document.createElement('div');
  frame.style.width = `${width}px`;
  frame.append(card);
  document.body.append(frame);
  await frames();
  await settle();
}

const root = (): ShadowRoot => card.shadowRoot as ShadowRoot;
const all = <T extends Element = HTMLElement>(
  selector: string,
  within: ParentNode = root(),
): T[] => [...within.querySelectorAll<T>(selector)];
const one = <T extends Element = HTMLElement>(selector: string): T => {
  const [found] = all<T>(selector);
  if (!found) throw new Error(`No ${selector}`);
  return found;
};
const clean = (text: string | null | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim();
const textOf = (selector: string): string => clean(one(selector).textContent);
const focus = (name: string): HTMLElement => one(`[data-focus="${name}"]`);
const tap = async (name: string): Promise<void> => {
  focus(name).click();
  await settle();
};
const press = async (name: string, value: string): Promise<void> => {
  focus(name).dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }));
  await settle();
};
const status = (): string => textOf('[role="status"]');
const chosenDay = (): string => textOf('.details .step div');
const change = async (states: HomeAssistant['states']): Promise<void> => {
  const hass = card.hass as HomeAssistant;
  card.hass = { ...hass, states: { ...hass.states, ...states } };
  await settle();
};

beforeEach(() => {
  // Not the frames: the observers of the browser need them.
  vi.useFakeTimers({
    now: NOW,
    toFake: ['Date', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'],
  });
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('rating', () => {
  it('LAY-1 accepts everything that Home Assistant sets on a card', async () => {
    await mount();
    const before = root().innerHTML.length;
    Object.assign(card, {
      layout: 'grid',
      isPanel: false,
      editMode: false,
      lovelace: {},
      index: 0,
    });
    Object.assign(card, { connectedWhileHidden: true, path: [0, 0], view: 0, narrow: true });
    card.requestUpdate();
    await settle();
    expect(root().innerHTML.length).toBe(before);
  });

  it('RATE-1 RATE-2 RATE-6 rates today with a word, a symbol and the numbers', async () => {
    await mount();
    expect(textOf('.verdict')).toBe(
      'Rather short burns Today: 19 starts for heating, 8.4 minutes each 1 cycling phase',
    );
    expect(one('.verdict').className).toContain('rather_short');
    expect((one('.verdict ha-icon') as unknown as { icon: string }).icon).toBe('mdi:alert');
  });

  it('RATE-1 rates yesterday as long as today says too little', async () => {
    const early = Date.parse('2026-01-15T07:30:00Z');
    vi.setSystemTime(early);
    await mount({ now: early });
    expect(textOf('.verdict')).toContain('Yesterday:');
  });

  it('RATE-4 says when the counters do not tell heating from hot water', async () => {
    await mount(SCENES.counters());
    expect(textOf('.verdict')).toContain('Today: 20 starts, 8.7 minutes each');
    expect(textOf('.verdict')).toContain('covers both');
  });

  it('RATE-5 USE-9 explains the terms and that the limits are rules of thumb', async () => {
    await mount({}, { thresholds: { long_burn: 12, short_burn: 4 } });
    expect(all('.help')).toHaveLength(0);
    await tap('help');
    expect(focus('help').getAttribute('aria-expanded')).toBe('true');
    expect(textOf('.help')).toMatch(/short cycling.*cycling phase.*4 and 12.*rules of thumb/);
    await tap('help');
    expect(all('.help')).toHaveLength(0);
  });
});

describe('now', () => {
  it('NOW-1 NOW-2 shows what the boiler does, power and flow temperature', async () => {
    await mount();
    expect(textOf('.now')).toBe('Heating since 13:48 Power 32 % Flow 52.4 °C, target 55 °C');
    const state = (state: string) => ({
      state,
      attributes: {},
      last_changed: new Date(NOW).toISOString(),
    });
    await change({ [ENTITIES.burngas]: state('off') });
    expect(textOf('.now')).toBe('Burner off since 14:00 Flow 52.4 °C, target 55 °C');
  });

  it('NOW-3 A11Y-16 says that the boiler is gone and that it is back', async () => {
    await mount();
    const { states } = createHome({ now: NOW, ...SCENES.gone(NOW) }).hass;
    const before = card.hass?.states ?? {};
    await change(states);
    expect(textOf('.message.warn')).toContain('No connection to the boiler since Jan 15, 13:20');
    expect(status()).toContain('No connection');
    expect(all('.now')).toHaveLength(0);
    expect(all('.plot')).toHaveLength(1);
    await change(before);
    expect(status()).toBe('The boiler is connected again.');
  });

  it('A11Y-17 announces no live values', async () => {
    await mount();
    const value = (state: string) => ({ state, attributes: { unit_of_measurement: '%' } });
    await change({ [ENTITIES.curburnpow]: value('45') });
    expect(textOf('.now')).toContain('45 %');
    await change({
      [ENTITIES.burngas]: {
        state: 'off',
        attributes: {},
        last_changed: new Date(NOW).toISOString(),
      },
    });
    expect(status()).toBe('');
  });
});

describe('last 24 hours', () => {
  it('DAY-1 has one row, or two if it is narrow', async () => {
    await mount();
    expect(one('.timeline').getAttribute('height')).toBe('74');
    document.body.replaceChildren();
    await mount({}, {}, 360);
    expect(one('.timeline').getAttribute('height')).toBe('148');
  });

  it('DAY-2 marks cycling phases and names them, the newest first', async () => {
    await mount();
    expect(all('.timeline .phase')).toHaveLength(1);
    expect(
      all('section:first-of-type .phases li span').map((item) => clean(item.textContent)),
    ).toEqual(['09:40 to 11:56: 13 short burns, about 3.3 minutes each']);
  });

  it('CAUSE-1 CAUSE-3 names a likely cause for a phase and what to check', async () => {
    await mount({ outdoor: () => 12 }, { entities: { outdoor: OUTDOOR } });
    const first = 'section:first-of-type';
    expect(textOf(`${first} .phases p`)).toMatch(
      /^Flow at its target in 13 of 13 burns, at 43 % power\. Mild outside: 12 °C\. All pauses about \d minutes\.$/,
    );
    expect(textOf(`${first} .causes`)).toMatch(
      /^Likely causes The boiler makes more heat than the radiators take\. Are enough of them open\?/,
    );
    // The history of the burner, and once what was measured in the phase.
    expect(calls.filter(({ type }) => type.startsWith('history'))).toHaveLength(2);
  });

  it('CAUSE-1 says so if the data show no cause', async () => {
    await mount({ names: ['burnstarts', 'burngas', 'tapwateractive'] });
    for (let n = 0; n < 4; n++) await tap('day-previous');
    expect(textOf('.details .phases')).toContain('The data show no cause.');
  });

  it('CAUSE-1 USE-5 shows the phases without a cause if the request fails', async () => {
    const home = createHome({ now: NOW });
    const { callWS } = home.hass;
    home.hass.callWS = async <T>(message: { type: string } & Record<string, unknown>) => {
      if (String(message.entity_ids).includes(ENTITIES.curflowtemp)) throw new Error('no');
      return callWS<T>(message);
    };
    await mount({}, {}, 900, home);
    expect(all('section:first-of-type .phases li')).toHaveLength(1);
    expect(all('.phases p')).toHaveLength(0);
  });

  it('DAY-3 A11Y-1 A11Y-23 steps through the burns with buttons and arrow keys', async () => {
    await mount();
    const step = () => textOf('.step div');
    expect(step()).toBe('Heating, 13:48, 12 min still running, 44 min pause before it');
    expect(focus('burn-next').getAttribute('aria-disabled')).toBe('true');
    await tap('burn-previous');
    expect(step()).toContain('12:55');
    await press('burns', 'ArrowLeft');
    expect(step()).toContain('11:52');
    await press('burns', 'Home');
    expect(step()).toContain('yesterday');
    expect(focus('burn-previous').getAttribute('aria-disabled')).toBe('true');
    await press('burns', 'End');
    expect(step()).toContain('13:48');
    expect(focus('burns').getAttribute('aria-valuetext')).toContain('Heating, 13:48');
  });

  it('DAY-3 a tap picks the nearest burn', async () => {
    await mount();
    const box = focus('burns').getBoundingClientRect();
    // 15 minutes after the end of the burn that began at 12:55.
    const x = box.left + box.width * ((23 * 60 + 19) / (24 * 60));
    focus('burns').dispatchEvent(new MouseEvent('click', { clientX: x, clientY: box.top + 20 }));
    await settle();
    expect(textOf('.step div')).toContain('12:55');
  });

  it('DAY-4 draws times without data differently', async () => {
    await mount();
    expect(all('.timeline .unknown')).toHaveLength(0);
    document.body.replaceChildren();
    await mount(SCENES.gone(NOW));
    expect(all('.timeline .unknown')).toHaveLength(1);
    expect(textOf('section .legend')).toContain('No data');
  });

  it('A11Y-18 PAST-5 shows the burns as a table', async () => {
    await mount();
    await tap('burnsTable');
    expect(all('section:first-of-type tbody tr')).toHaveLength(28);
    expect(clean(one('section:first-of-type tbody tr').textContent)).toBe(
      '13:48 Heating still running',
    );
    await tap('burnsTable');
    expect(all('.timeline')).toHaveLength(1);
  });

  it('SRC-4 is left out without an entity for the burner', async () => {
    await mount(SCENES.counters());
    expect(all('h3').map((title) => clean(title.textContent))).toEqual(['Past days', 'Compare']);
    expect(all('.now')).toHaveLength(0);
  });
});

describe('past days', () => {
  it('PAST-1 PAST-2 draws starts, minutes and limits for 7 or 30 days', async () => {
    await mount();
    // Seven days with starts, six of them with minutes per start: one has a gap.
    expect(all('.plot .heating')).toHaveLength(7 + 6);
    expect(all('.plot .gap')).toHaveLength(1);
    expect(all('.plot .limit')).toHaveLength(2);
    expect(clean(all('.past .legend').at(-1)?.textContent)).toMatch(/from 10 min.*under 5 min/);
    await tap('range-30');
    expect(focus('range-30').getAttribute('aria-pressed')).toBe('true');
    expect(all('.plot .heating').length).toBeGreaterThan(50);
    expect(status()).toMatch(/^Dec 17 to Jan 15: \d+ starts per day on average$/);
  });

  it('PAST-3 shows the numbers and the timeline of the chosen day', async () => {
    await mount();
    expect(chosenDay()).toBe('Today, January 15 Rather short burns, so far, 1 cycling phase');
    await tap('day-previous');
    expect(chosenDay()).toMatch(/^Yesterday, January 14 Long burns/);
    expect(all('.details tbody th').map((name) => clean(name.textContent))).toEqual([
      'Starts',
      'Burner time',
      'Per start',
    ]);
    expect(all('.details .timeline')).toHaveLength(1);
  });

  it('NUM-6 NUM-8 shows the median, and how many starts were too short', async () => {
    await mount();
    for (let n = 0; n < 4; n++) await press('days', 'ArrowLeft');
    expect(textOf('.details')).toMatch(/Half of the burns for heating lasted \d+ min or less\./);
    expect(textOf('.details')).toContain('6 more starts were too short to be recorded.');
  });

  it('NUM-5 A11Y-19 a day with a gap is incomplete, a day without data shows no zero', async () => {
    await mount();
    for (let n = 0; n < 5; n++) await tap('day-previous');
    expect(chosenDay()).toContain('Not rated: data are missing');
    expect(focus('days').getAttribute('aria-valuetext')).toContain('data are missing');
    expect(all('.details tbody tr:last-child td').map((cell) => clean(cell.textContent))).toEqual([
      '–',
      '–',
    ]);
    await tap('range-30');
    for (let n = 0; n < 13; n++) await press('days', 'ArrowLeft');
    expect(chosenDay()).toContain('Not rated: no data');
    expect(all('.details table')).toHaveLength(0);
  });

  it('PAST-5 has the same data as a table', async () => {
    await mount();
    await tap('daysTable');
    const rows = all('.past > div:first-child tbody tr').map((row) => clean(row.textContent));
    expect(rows).toHaveLength(7);
    expect(rows[0]).toBe('Thu, 1/15 19 1 8.4 min');
    expect(rows[5]).toMatch(/–$/);
  });

  it('PAST-6 a tap anywhere picks the nearest day', async () => {
    await mount({}, {}, 360);
    await tap('range-30');
    const box = focus('days').getBoundingClientRect();
    const click = { clientX: box.left + box.width * (28.5 / 30), clientY: box.top + 5 };
    focus('days').dispatchEvent(new MouseEvent('click', click));
    await settle();
    expect(chosenDay()).toContain('Yesterday');
  });

  it('USE-6 leads back to today, also if the chosen day is out of range', async () => {
    await mount();
    expect(focus('today').getAttribute('aria-disabled')).toBe('true');
    await tap('day-previous');
    await tap('today');
    expect(chosenDay()).toContain('Today');
    await tap('range-30');
    await press('days', 'Home');
    await tap('range-7');
    expect(chosenDay()).toContain('Today');
  });
});

describe('weeks, months and years', () => {
  const bars = () => focus('days').getAttribute('aria-valuemax');

  it('PAST-4 adds days up to weeks, months and years', async () => {
    await mount();
    await tap('range-week');
    expect(focus('range-week').getAttribute('aria-pressed')).toBe('true');
    // 45 days: from December 2 to January 15.
    expect(bars()).toBe('7');
    expect(status()).toMatch(/^Dec 2 to Jan 15: \d+ starts per day on average$/);
    expect(chosenDay()).toMatch(/^Jan 11 to Jan 15 .*so far/);
    expect(all('.details .timeline')).toHaveLength(0);
    expect(all('.details tbody th').map((name) => clean(name.textContent))).toEqual([
      'Starts',
      'Starts per day',
      'Burner time',
      'Per start',
    ]);
    await tap('range-month');
    expect(bars()).toBe('2');
    await tap('day-previous');
    expect(chosenDay()).toMatch(/^December 2025 .*data for 29 of 30 days/);
    await tap('range-year');
    expect(bars()).toBe('2');
    expect(chosenDay()).toMatch(/^2026 /);
  });

  it('PAST-4 PERF-5 USE-5 waits for the old days without asking again and again', async () => {
    await mount({ days: 80 });
    const { callWS } = card.hass as HomeAssistant;
    let answer = (): void => {};
    const waiting = new Promise<void>((done) => {
      answer = done;
    });
    let asked = 0;
    let drawn = 0;
    const update = card.requestUpdate.bind(card);
    card.requestUpdate = (...what) => {
      // Without an end, the browser would hang and never get to the answer.
      if (++drawn > 100) throw new Error('It never ends');
      update(...what);
    };
    card.hass = {
      ...(card.hass as HomeAssistant),
      callWS: async <T>(message: { type: string } & Record<string, unknown>) => {
        asked++;
        await waiting;
        return callWS<T>(message);
      },
    };
    await tap('range-week');
    expect(textOf('.past, section:nth-of-type(2)')).toContain('Loading');
    expect(asked).toBe(1);
    expect(drawn).toBeLessThan(20);
    answer();
    await settle();
    expect(focus('days').getAttribute('aria-valuemax')).toBe('12');
  });

  it('PAST-4 the week begins as set in the profile', async () => {
    await mount();
    card.hass = {
      ...card.hass,
      locale: { language: 'en', time_format: '24', first_weekday: 'monday' },
    } as typeof card.hass;
    await tap('range-week');
    expect(chosenDay()).toMatch(/^Jan 12 to Jan 15 /);
  });

  it('PAST-4 PAST-5 has the averages as a table', async () => {
    await mount();
    await tap('range-week');
    await tap('daysTable');
    expect(textOf('.past caption')).toBe('Starts per day on average');
    expect(all('.past > div:first-child tbody tr')).toHaveLength(7);
  });

  it('PAST-4 is not offered without counters', async () => {
    await mount(SCENES.flame());
    expect(all('[data-focus^="range-"]')).toHaveLength(2);
    expect(all('h3').map((title) => clean(title.textContent))).not.toContain('Compare');
  });
});

describe('comparison', () => {
  const section = () => all('section').at(-1) as Element;
  const words = () => clean(section().textContent);
  const names = () => all('thead th', section()).map((name) => clean(name.textContent));

  it('COMP-1 compares the last 7 or 30 days with those before', async () => {
    await mount({ days: 80 });
    expect(names()).toEqual(['Jan 1 to Jan 7', 'Jan 8 to Jan 14']);
    expect(words()).toMatch(/\d+ starts? (fewer|more) per day, each .* (longer|shorter)\./);
    await tap('compare-30');
    expect(names()).toEqual(['Nov 16 to Dec 15', 'Dec 16 to Jan 14']);
    expect(status()).toMatch(/per day/);
  });

  it('COMP-1 COMP-4 says when there are not enough days', async () => {
    await mount({ recordedSince: NOW - 3 * 86_400_000 });
    expect(words()).toContain('not enough days');
  });

  it('COMP-2 COMP-4 compares before and after a chosen day, without the day', async () => {
    await mount();
    expect(words()).toContain('You changed something?');
    for (let n = 0; n < 4; n++) await tap('day-previous');
    await tap('compare-day');
    expect(names()).toEqual(['Jan 8 to Jan 10', 'Jan 12 to Jan 14']);
    expect(focus('compare-change').getAttribute('aria-pressed')).toBe('true');
    expect(textOf('[data-focus="compare-change"]')).toBe('Before and after Jan 11');
    // January 10 has a gap.
    expect(words()).toContain('Days with data 2 of 3 3 of 3');
    expect(words()).not.toContain('You changed something?');
  });

  it('COMP-2 takes the day from the configuration, also an old one', async () => {
    await mount({ days: 80 }, { change: '2025-11-10' });
    expect(names()).toEqual(['Oct 28 to Nov 9', 'Nov 11 to Nov 23']);
  });

  it('COMP-2 USE-5 does not say that days are missing while they are loading', async () => {
    const home = createHome({ now: NOW, days: 80 });
    const { callWS } = home.hass;
    home.hass.callWS = async <T>(message: { type: string } & Record<string, unknown>) => {
      // Only the request for all days asks so far back.
      if (String(message.start_time) < '2020') await new Promise(() => {});
      return callWS<T>(message);
    };
    await mount({}, { change: '2025-11-10' }, 900, home);
    expect(words()).toContain('Loading');
    expect(words()).not.toContain('not enough days');
  });

  it('COMP-3 shows the outdoor temperature, and warns if it differs a lot', async () => {
    await mount({}, {});
    expect(words()).toContain('Milder or colder weather');
    document.body.replaceChildren();
    await mount({ outdoor: (back) => (back > 7 ? 9 : 2) }, { entities: { outdoor: OUTDOOR } });
    expect(words()).toContain('The weather was different.');
    expect(words()).toContain('Outside 9 °C 2 °C');
    document.body.replaceChildren();
    await mount({ outdoor: () => 4 }, { entities: { outdoor: OUTDOOR } });
    expect(words()).toContain('Outside 4 °C 4 °C');
    expect(words()).not.toContain('weather');
  });
});

describe('gas', () => {
  const both = { entities: { gas: GAS, outdoor: OUTDOOR } };
  const cell = (name: string, within: string): string =>
    clean(
      all(`${within} tr`).find((row) => clean(row.querySelector('th')?.textContent) === name)
        ?.textContent,
    );

  it('GAS-1 shows the gas of a day and of a month', async () => {
    await mount({ gas: true }, { entities: { gas: GAS } });
    // 175 minutes of flame today.
    expect(cell('Gas', '.details')).toBe('Gas 3.5 m³');
    await tap('range-month');
    await tap('day-previous');
    expect(cell('Gas', '.details')).toMatch(/^Gas \d+(\.\d)? m³$/);
    expect(cell('Gas per day', '.details')).toMatch(/ m³$/);
    expect(cell('Gas per degree day', '.details')).toBe('');
    await tap('help');
    expect(textOf('.help')).not.toContain('Degree days');
  });

  it('GAS-2 compares gas per degree day and explains it', async () => {
    await mount({ gas: true, outdoor: (back) => (back > 7 ? 5 : -5) }, both);
    const section = 'section:last-of-type';
    expect(cell('Gas per degree day', section)).toMatch(/0\.\d+ m³ 0\.\d+ m³$/);
    expect(textOf(section)).toMatch(/\d+ % less gas per degree day\./);
    await tap('help');
    expect(textOf('.help')).toContain('20 °C minus the average outside');
  });

  it('GAS-3 shows no gas without a meter', async () => {
    await mount();
    expect(root().textContent).not.toMatch(/\bgas\b/i);
  });
});

describe('when something is missing', () => {
  it('USE-4 USE-5 says that there is no boiler and what to do', async () => {
    await mount(SCENES.empty());
    expect(textOf('.verdict')).toMatch(/^No boiler found .*EMS-ESP.*card settings\.$/);
    expect(all('section')).toHaveLength(0);
  });

  it('SRC-9 names disabled entities and the step that fixes it', async () => {
    await mount({ names: ['burngas'], disabled: ['burngas'] });
    expect(textOf('.verdict')).toContain('Burner on or off. Enable them');
    document.body.replaceChildren();
    await mount(SCENES.statistics());
    expect(textOf('.message')).toContain('No long-term statistics yet for: All burner starts');
  });

  it('SRC-2 says that there are several boilers', async () => {
    await mount(SCENES.several());
    expect(textOf('.message')).toContain('2 boilers were found');
  });

  it('SRC-5 says that short burns can be missing without a counter', async () => {
    await mount(SCENES.flame());
    expect(textOf('.message')).toContain('Without a counter of starts');
    expect(textOf('.now')).toContain('Burner on');
    expect(root().textContent).not.toContain('Hot water');
  });

  it('SRC-4 lists what was found while the card is edited', async () => {
    await mount(SCENES.disabled());
    expect(all('dl')).toHaveLength(0);
    card.preview = true;
    await settle();
    expect(textOf('dl')).toContain('All burner starts sensor.boiler_starts');
    expect(textOf('dl')).toContain('Starts for heating disabled in Home Assistant');
  });

  it('USE-5 USE-8 shows that it is loading, never that there were no starts', async () => {
    await mount();
    const pending = document.createElement('boiler-cycle-card') as BoilerCycleCard;
    pending.setConfig({});
    pending.hass = { ...(card.hass as HomeAssistant), callWS: () => new Promise(() => {}) };
    document.body.append(pending);
    await pending.updateComplete;
    expect(clean(pending.shadowRoot?.querySelector('.wait')?.textContent)).toBe('Loading …');
  });

  it('A11Y-16 says that loading failed, and when it works again', async () => {
    let broken = true;
    await mount({ fail: () => broken });
    expect(textOf('.message.warn')).toContain('did not send the data');
    expect(status()).toContain('did not send the data');
    broken = false;
    await vi.advanceTimersByTimeAsync(5 * MINUTE + 1000);
    await settle();
    expect(status()).toBe('The past is loaded.');
    expect(all('.message.warn')).toHaveLength(0);
    broken = true;
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    await settle();
    expect(textOf('.message.warn')).toMatch(/^No new data since Jan 15, 14:05/);
    expect(all('.plot')).toHaveLength(1);
  });

  it('SRC-8 damaged values cause no error', async () => {
    await mount();
    const broken = { state: '<b>', attributes: null } as never;
    await change(Object.fromEntries(Object.values(ENTITIES).map((id) => [id, broken])));
    expect(all('ha-card')).toHaveLength(1);
    expect(all('b')).toHaveLength(0);
  });
});

describe('behaviour', () => {
  it('PERF-1 other entities cause no update', async () => {
    await mount();
    const render = vi.spyOn(card as unknown as { render: () => unknown }, 'render');
    await change({ 'sensor.other': { state: '1', attributes: {} } });
    expect(render).not.toHaveBeenCalled();
    await change({ [ENTITIES.curburnpow]: { state: '40', attributes: {} } });
    expect(render).toHaveBeenCalled();
  });

  it('PERF-5 asks for nothing while nobody can see it', async () => {
    await mount();
    calls.length = 0;
    card.style.display = 'none';
    await frames();
    await vi.advanceTimersByTimeAsync(20 * MINUTE);
    expect(calls).toHaveLength(0);
    card.style.display = '';
    await frames();
    await settle();
    expect(calls.length).toBeGreaterThan(0);
  });

  it('PERF-4 A11Y-6 new data keep focus and choice', async () => {
    await mount();
    await tap('day-previous');
    await tap('burn-previous');
    focus('day-previous').focus();
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    await settle();
    expect(root().activeElement).toBe(focus('day-previous'));
    expect(chosenDay()).toContain('Yesterday');
    expect(textOf('.step div')).toContain('12:55');
  });

  it('SAFE-2 renders the title as text', async () => {
    await mount({}, { title: '<img src=x>' });
    expect(textOf('h2')).toBe('<img src=x>');
    expect(all('img')).toHaveLength(0);
  });

  it('SAFE-1 SRC-6 sends no command that changes anything', async () => {
    await mount();
    const allowed = ['config/entity_registry/list', 'history/history_during_period'];
    allowed.push('recorder/statistics_during_period');
    expect([...new Set(calls.map(({ type }) => type))].sort()).toEqual(allowed.sort());
  });

  it('A11Y-22 I18N-1 shows everything in the language of the card', async () => {
    await mount({ language: 'de' });
    expect(one('ha-card').getAttribute('lang')).toBe('de');
    expect(textOf('.verdict')).toContain('Läuft eher kurz Heute: 19 Starts fürs Heizen, je 8,4');
  });

  it('comes back after it was taken off the page', async () => {
    await mount();
    const parent = card.parentElement;
    card.remove();
    calls.length = 0;
    await vi.advanceTimersByTimeAsync(20 * MINUTE);
    expect(calls).toHaveLength(0);
    parent?.append(card);
    await frames();
    await settle();
    expect(calls.length).toBeGreaterThan(0);
  });

  it('is offered in the card picker', () => {
    const { customCards = [] } = window as unknown as { customCards?: { type: string }[] };
    expect(customCards.map(({ type }) => type)).toContain('boiler-cycle-card');
    expect(BoilerCycleCard.getStubConfig()).toEqual({});
    expect(BoilerCycleCard.getConfigForm().schema.length).toBeGreaterThan(4);
  });
});
