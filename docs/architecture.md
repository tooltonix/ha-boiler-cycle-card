# Architecture

Status: 2026-12-30, version 0.4.

## Data flow

```mermaid
flowchart LR
  Boiler -- EMS bus --> Gateway[EMS-ESP]
  Gateway -- "MQTT discovery" --> HA[Entities in Home Assistant]
  HA -- "live states" --> Source
  HA -- "history, about 10 days" --> Source
  HA -- "long-term statistics, for years" --> Source
  Source[Source adapter] -- "counters, burns" --> Model[Days, rating, cycling phases]
  Model --> View[Rating, timeline, charts]
```

The card has no backend and never talks to the gateway or the boiler.

## Two kinds of data

Everything rests on this distinction ([ADR 3](adr/0003-counters-count-history-shows.md)):

| | Counters | History |
|---|---|---|
| Comes from | The boiler counts itself | Home Assistant records each change of the burner |
| Reaches back | Years | 10 days by default (`purge_keep_days`) |
| Used for | Starts, burner minutes, minutes per start | Length and time of single burns, pauses, cycling phases |
| Misses | Nothing, but does not know when within the 5 minutes or the hour | Very short burns between two messages |
| Home Assistant command | `recorder/statistics_during_period` with `change` and `state` | `history/history_during_period` |

Checked with one boiler over seven days: on six of them, both had exactly the same number of starts. On the seventh, a day with many very short burns, the history lacked about one start in six. The burner minutes differed by at most one minute on every finished day.

## Modules

```text
src/
  boiler-cycle-card.ts  Lit element: sections, choices, announcements
  loader.ts             What to ask Home Assistant and when, failures
  facts.ts              Loaded data and live states → what the sections show
  timeline.ts           Bars of single burns, their text and their table
  days-chart.ts         Starts and minutes per start for each day, table, numbers of a day
  editor.ts             The form of the visual editor
  config.ts             Defaults and validation
  styles.ts             Styles, and colours mixed from those of the theme
  model/                Pure functions, no Lit, no Home Assistant
    types.ts            Burn, Day, Period, Rating
    burns.ts            On and off changes → burns, pauses, cut-off burns
    days.ts             Counters → days, also with gaps and resets
    rating.ts           Limits, levels, the sentence at the top
    phases.ts           Cycling phases
    causes.ts           Likely causes of cycling phases
    periods.ts          Days → weeks, months, years
    gas.ts              Gas and degree days
    compare.ts          Two times side by side
    calendar.ts         Days in the time zone of Home Assistant
  sources/
    source.ts           Interface of all sources
    ems-esp.ts          Unique IDs of EMS-ESP → roles
    manual.ts           Entities set by hand
    recorder.ts         History and statistics, loading only what is new
    details.ts          Temperatures and power around cycling phases
  ha/                   The few Home Assistant types we need
  i18n/                 en.json, de.json
  shared/               General code, see shared-code.md
demo/                   Static demo with invented boilers
a11y/                   Accessibility checks on the demo
e2e/                    Tests in a real Home Assistant
```

Rules:

- `model/` is pure: it imports neither Lit nor Home Assistant code, and gets the current time as an argument.
- Only `sources/` knows names of EMS-ESP and commands of Home Assistant.
- `shared/` knows nothing about boilers and imports nothing from outside its folder except Lit.
- Lit is the only runtime dependency. Charts are drawn as SVG by the card ([ADR 6](adr/0006-own-svg-charts.md)).

## Finding the entities

The card asks once for `config/entity_registry/list`, which every user may call, and looks at entities of the platform `mqtt`. EMS-ESP builds the unique ID from the device and a short name. The format is a setting of EMS-ESP:

| Format in EMS-ESP | Unique ID of the counter for hot water |
|---|---|
| Single instance (default) | `boiler_dhw_starts` |
| Multiple instances | `<base>_boiler_dhw_starts` |
| Single instance, names before 3.6.5 | `boiler_wwstarts` |
| Multiple instances, names before 3.6.5 | `<base>_boiler_wwstarts` |

`<base>` is the MQTT base of the gateway, with `_` instead of `/`. The even older format of version 3.4 uses long English names. It is not detected; the entities can be set by hand.

| Role | Short name | Older name | Needed |
|---|---|---|---|
| All starts | `burnstarts` | | one of these two |
| Burner on | `burngas` | | |
| All burner minutes | `burnworkmin` | | |
| Heating starts, minutes | `heatstarts`, `heatworkmin` | | |
| Hot water starts, minutes | `dhw_starts`, `dhw_workm` | `wwstarts`, `wwworkm` | |
| Hot water on | `tapwateractive` | | |
| Burner power | `curburnpow` | | |
| Flow temperature, target | `curflowtemp`, `selflowtemp` | | |

Names and formats were read from the source of EMS-ESP 3.9.1 (`src/core/mqtt.cpp`, `src/devices/boiler.cpp`) and compared with one gateway that runs 3.8.6. The older names were only read, not tried.

If heating starts are missing but hot water starts exist, heating is the difference to all starts. On the boiler we looked at, heating and hot water together added up to all starts on every day.

## From counters to days

1. Ask for the statistics of the counters: `day` for past days, `5minute` for the current day.
2. The change of a day is the number of starts of that day. Home Assistant has already handled resets: a drop of more than 10 % counts as a new beginning.
3. A smaller drop appears as a negative change. It happens when a counter falls by one minute and rises again. Within a day it cancels out; a day that stays negative counts as damaged (NUM-4).
4. For today, add the difference between the current state and the last `state` in the statistics (NUM-2).
5. A day whose hours are not all there is incomplete (NUM-5).

Home Assistant forms days in its own time zone. The card uses `hass.config.time_zone` for everything it calculates itself (NUM-3).

## From history to burns

1. Sort the changes of the burner. `on` begins a burn, everything else ends it.
2. `unavailable` and `unknown` end a burn and mark it as cut off. The time until the next known state is a gap, not a pause.
3. A burn is for hot water if hot water was on for more than half of it (NUM-7).
4. Look for cycling phases among burns for heating (see [terms](spec.md#3-terms)). Gaps and hot water end a phase.

## Loading

- Nothing is loaded before the card is visible (PERF-5).
- History and statistics are loaded side by side. Each section shows its own state, so a slow history does not block the rating.
- Afterwards, live states extend the last burn. History and statistics are asked for every 5 minutes while the card is visible, but only what is new. The last minute of the history is asked for again, because Home Assistant writes it with a delay.
- The last 61 days are loaded at once: enough for 30 days and for the 30 days before them. Weeks, months, years and a change that is longer ago need all daily rows. They are loaded once, when somebody chooses them.
- Temperatures and power change every few seconds, so their history is loaded only around the cycling phases on the screen, and once for each.
- Weeks, months and years are added up from days (`model/periods.ts`), so they follow the same rules for gaps, and the first day of the week can be the one from the profile. Home Assistant would only offer weeks that begin on Monday.
- If a request fails, the last data stay, with a message and their time.

## Tooling and packaging

As in the sister projects ([ADR 4](adr/0004-typescript-lit-vite.md)). `dist/` is not committed. The release workflow will build `boiler-cycle-card.js` and attach it to the GitHub release. Minimum version: Home Assistant 2026.11, the first one with the built-in Marketplace.
