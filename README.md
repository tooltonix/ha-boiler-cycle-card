<img src="docs/images/logo.png" width="96" alt="Logo of Boiler Cycle Card: a flame with a circular arrow">

# Boiler Cycle Card

Does your gas boiler start too often? A Home Assistant dashboard card that shows how many times the burner starts, how long it stays on, and whether it short-cycles.

It is for everyone with a gas boiler that is connected to Home Assistant through [EMS-ESP](https://emsesp.org), for example from Bosch, Buderus, Junkers, Nefit or Worcester.

**[Try the demo](https://tooltonix.github.io/ha-boiler-cycle-card/)** (the boiler in it is invented)

> **Status:** early, version 0.x. It is tested with an invented boiler in a real Home Assistant. Its calculations were compared with the data of **one real boiler**. See the [roadmap](docs/roadmap.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/images/desktop-dark.png">
  <img src="docs/images/desktop-light.png" width="860" alt="The card, wide: the rating Rather short burns with 19 starts for heating of 8.4 minutes each, what the boiler does now, a timeline of the last 24 hours with a cycling phase, two charts with starts and minutes per start of seven days, a table with the numbers of today, and a comparison of the last seven days with the seven before.">
</picture>

## Why

A boiler that starts dozens of times a day for a few minutes each time wears out faster and wastes gas. This is called short cycling. Your boiler already counts its starts, and Home Assistant already keeps the numbers. This card turns them into an answer.

## What it shows

- **A rating** in one sentence: long burns, rather short burns, or short cycling, with the numbers behind it.
- **Now:** heating, hot water or off, since when, with burner power and flow temperature.
- **The last 24 hours** as a timeline of single burns. It names the cycling phases: many short burns in a row.
- **The last 7 or 30 days:** starts per day and minutes per start. Choose a day to see its numbers and its timeline.
- **Weeks, months and years:** the average per day, as far back as Home Assistant has recorded your boiler.
- **Likely causes:** for each cycling phase, what the data show and what you can check.
- **Gas, if you have a meter:** per day, month and year, and per degree day, so that cold and mild weeks can be compared.
- **Compare:** the last 7 or 30 days with those before, or the days before and after you changed something.
- **Heating and hot water apart**, because short burns for hot water are normal.
- Both charts **as a table**.

Past days come from the long-term statistics of Home Assistant. They reach back to when it first recorded your boiler, not only to when you installed the card.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/images/phone-dark.png">
  <img src="docs/images/phone-light.png" width="390" alt="The same card on a phone. The timeline is split into two rows of 12 hours.">
</picture>

**The card only reads.** It never changes a setting of your boiler. It is no safety device and does not replace a heating engineer.

## Requirements

- Home Assistant 2026.11 or newer.
- [EMS-ESP](https://emsesp.org) with MQTT and **MQTT discovery** switched on. The card was checked with entities of version 3.8.

Boilers with other integrations can work if you [choose the entities by hand](#options). Nobody has tried that yet.

<!-- ha-marketplace:exclude-start -->
## Installation

### From the Marketplace

The Marketplace is built into Home Assistant since version 2026.11 and replaces HACS. You need administrator rights.

The card is not in the default catalog yet. Add it from its link, which needs a GitHub account:

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=tooltonix&repository=ha-boiler-cycle-card&category=plugin)

Or by hand:

1. Go to **Settings > Marketplace** and choose **Add from link**.
2. Enter `https://github.com/tooltonix/ha-boiler-cycle-card` and the type **Dashboard**. Connect your GitHub account if you are asked to.

Then:

1. Open **Boiler Cycle Card** in the Marketplace and choose **Install**.
2. Reload the browser page.

New versions appear under **Settings > Updates**.

### Manual

1. Download `boiler-cycle-card.js` from the [latest release](https://github.com/tooltonix/ha-boiler-cycle-card/releases).
2. Copy it to `/config/www/`. If you had to create the `www` folder, restart Home Assistant.
3. Go to **Settings > Dashboards**, open the menu at the top right and choose **Resources**.
4. Add `/local/boiler-cycle-card.js` as a **JavaScript module**.
5. Reload the browser page.

To update, replace the file and clear the browser cache.
<!-- ha-marketplace:exclude-end -->

## Add the card

Edit a dashboard, choose **Add card** and pick **Boiler Cycle Card**. Or add it as YAML:

```yaml
type: custom:boiler-cycle-card
```

You need nothing else. The card finds the entities of EMS-ESP by itself, also after you renamed them. While you edit the dashboard, it lists what it found.

## Options

No option is required. You can also set them in the visual editor.

| Option | Default | Description |
|---|---|---|
| `title` | "Boiler" (translated) | Card title |
| `range` | `7` | Days in the chart at the start: `7` or `30` |
| `change` | none | Day on which you changed something, for example `2026-01-31`. The card compares the days before and after it |
| `entities.outdoor` | none | Outdoor temperature with long-term statistics. The comparison then says if the weather was different, and mild weather is named as a likely cause |
| `entities.gas` | none | Gas meter with long-term statistics. With the outdoor temperature too, the card shows gas per degree day |
| `device` | found automatically | Boiler, only needed if there are several |
| `thresholds.long_burn` | `10` | Minutes per start from which burns are long |
| `thresholds.short_burn` | `5` | Minutes per start below which the card says short cycling |
| `thresholds.short_pause` | `10` | Minutes below which a pause belongs to a cycling phase |
| `language` | from Home Assistant | `en` or `de`. Other languages use English texts. |
| `entities.…` | found automatically | Single entities, see below |

Entities to choose by hand. The card needs `starts` or `burner`, everything else is optional:

| Option | Entity |
|---|---|
| `entities.starts`, `entities.minutes` | Counters of all burner starts and all burner minutes |
| `entities.heating_starts`, `entities.heating_minutes` | The same for heating only |
| `entities.dhw_starts`, `entities.dhw_minutes` | The same for hot water only |
| `entities.burner`, `entities.dhw_active` | Binary sensors: burner on, hot water on |
| `entities.power` | Current burner power |
| `entities.flow`, `entities.flow_target` | Flow temperature and its target |

Example:

```yaml
type: custom:boiler-cycle-card
title: Gas boiler
range: 30
thresholds:
  long_burn: 12
```

Example for a boiler without EMS-ESP. Counters need long-term statistics, so their `state_class` must be `total_increasing`:

```yaml
type: custom:boiler-cycle-card
entities:
  starts: sensor.my_burner_starts
  minutes: sensor.my_burner_minutes
  burner: binary_sensor.my_burner
```

## What the values mean

- **The rating** uses the average minutes per start for heating: from 10 minutes long burns, under 5 minutes short cycling. These limits are **rules of thumb, not a standard**. The reasons are in the [specification](docs/spec.md#6-limits). How your numbers change matters more than their level.
- **Not rated:** a day with fewer than 5 starts for heating, or with missing data. Until today has 5 starts, the card rates yesterday.
- **Cycling phase:** at least four short burns for heating in a row, with short pauses. A day can have long burns on average and still have a cycling phase.
- **Hatched areas** are times without data. A value that is not known is "–", never 0.
- **Counters and history:** starts and minutes come from the counters in the boiler. Single burns come from the history of Home Assistant, which it keeps for 10 days by default. The history can miss very short burns, so the two can differ a little. The card says so.

## Troubleshooting

**The card is not found** ("Custom element doesn't exist"). Check that the resource is listed with the type JavaScript module. Then reload the page without the browser cache. In the Home Assistant app, reset the frontend cache in the app settings, or restart the app.

**"No boiler found."** Check in the web interface of EMS-ESP that MQTT is connected and discovery is on. In Home Assistant, the boiler must appear as a device of the MQTT integration. If it does and the card still finds nothing, please send a [boiler report](https://github.com/tooltonix/ha-boiler-cycle-card/issues/new?template=03-boiler-report.yml).

**"These entities are disabled in Home Assistant."** Enable them on the device page of the boiler. Their past begins at that moment.

**"No long-term statistics yet."** Home Assistant writes the first ones after a few minutes. If the message stays for hours, check that the recorder does not exclude these entities.

**"No connection to the boiler since …"** The entities are unavailable. Check EMS-ESP and the MQTT broker.

**Hot water is counted as heating.** The boiler does not report the hot water counters, or they are disabled.

## Accessibility

The card targets WCAG 2.2 AA. It is checked with automatic tests and by keyboard in a browser, but **not with real screen readers**. The results and known gaps are listed in [docs/accessibility.md](docs/accessibility.md).

If something does not work for you, please [open an issue](https://github.com/tooltonix/ha-boiler-cycle-card/issues).

## Privacy

Heating data shows when people are at home, awake or in the shower.

- The card makes no requests to third parties, has no telemetry and loads nothing from the internet.
- It stores nothing, neither in Home Assistant nor in the browser.
- Do not post unedited screenshots of your own card publicly.

## Documentation

| | |
|---|---|
| [Specification](docs/spec.md) | What the card has to do, with an ID for each requirement |
| [Architecture](docs/architecture.md) | Where the data come from and how they are evaluated |
| [Decisions](docs/adr/README.md) | Why it is built this way |
| [Comparison](docs/comparison.md) | Similar projects, what we learned from them, and when they are the better choice |
| [Accessibility](docs/accessibility.md) | Target, result for each WCAG criterion, known gaps |
| [Testing](docs/testing.md) | How the card is tested |
| [Roadmap](docs/roadmap.md) | Versions and open work |

## Help

- **Tell us about your boiler** with a [boiler report](https://github.com/tooltonix/ha-boiler-cycle-card/issues/new?template=03-boiler-report.yml). It helps most right now, because boilers report different values.
- Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.
- Report security issues [privately](SECURITY.md).

Sister projects: [WiFi Tree Card](https://github.com/tooltonix/ha-wifi-tree-card) and [Zigbee Tree Card](https://github.com/tooltonix/ha-zigbee-tree-card).

## Licence

[MIT](LICENSE). The card contains [Lit](https://lit.dev), which has the BSD 3-Clause License.

This is an unofficial project. It does not belong to EMS-ESP or to any manufacturer of boilers.
