<img src="docs/images/logo.png" width="96" alt="Logo of Boiler Cycle Card: a flame with a circular arrow">

# Boiler Cycle Card

> **Status: not released yet.** The card is built and tested with an invented boiler. Tests in a real Home Assistant come next, see the [roadmap](docs/roadmap.md).

Does your gas boiler start too often? A Home Assistant dashboard card that shows how many times the burner starts, how long it stays on, and whether that is getting better.

It is for everyone with a gas boiler that is connected to Home Assistant through [EMS-ESP](https://emsesp.org), for example from Bosch, Buderus, Junkers, Nefit or Worcester.

## Why

A boiler that starts dozens of times a day for a few minutes each time wears out faster and wastes gas. This is called short cycling. Your boiler already counts its starts, and Home Assistant already keeps the numbers. This card turns them into an answer.

## What it will do

- **Rate the day** in one sentence: long burns, rather short burns, or short cycling, with the numbers behind it.
- **Show the last 24 hours** as a timeline of single burns, and name the phases in which the boiler cycled.
- **Show past days**, back to when Home Assistant first recorded your boiler, not only since the card was installed.
- **Keep heating and hot water apart**, because short burns for hot water are normal.
- **Compare** the days before and after a change, such as a lower heating curve (version 0.2).
- **Work without setup:** no helpers, no templates, no YAML. It finds the entities of EMS-ESP even if you renamed them.
- **Be honest:** gaps are shown as gaps, and rules of thumb are called rules of thumb.

**The card only reads.** It never changes a setting of your boiler. It is no safety device and does not replace a heating engineer.

## Requirements

Planned: Home Assistant 2026.11 or newer, and EMS-ESP with MQTT discovery switched on. Boilers with other integrations can work if you choose the entities by hand.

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

[MIT](LICENSE). This project does not belong to EMS-ESP or to any manufacturer of boilers.
