# Roadmap

Each version is usable on its own.

## Before the first code

- [x] Compared with similar projects
- [x] Checked with one real boiler that the counters and the history fit together
- [x] Specification, decisions, architecture
- [x] Specification approved (2026-12-30)
- [x] [Sketch](sketch.md) of the card, at 320 px and on a desktop, light and dark
- [x] Sketch approved (2026-12-30)

## 0.1 – Does my boiler short-cycle?

Analysis of the current state only: what EMS-ESP reports and what Home Assistant has recorded of it. No advice yet.

- [x] Project setup, CI, demo with an invented boiler
- [x] Find the entities of EMS-ESP, or set them by hand (SRC)
- [x] Days from the counters, burns from the history (NUM)
- [x] Rating for heating (RATE)
- [x] What the boiler does now (NOW)
- [x] Last 24 hours with cycling phases (DAY)
- [x] Last 7 or 30 days, details of a day, data as tables (PAST-1 to PAST-3, PAST-5, PAST-6)
- [x] English and German, visual editor
- [ ] End-to-end tests in Home Assistant
- [x] Accessibility: every criterion of WCAG 2.2 A and AA checked, except for the visual editor
- [ ] Accessibility of the visual editor, in Home Assistant
- [ ] README checked by following it in a fresh Home Assistant

## 0.2 – Is it getting better?

- [ ] Weeks, months and years (PAST-4)
- [ ] Compare two periods, before and after a change (COMP)

## 0.3 – Why?

- [ ] Likely causes and next steps (CAUSE)

## 0.4 – What does it cost?

- [ ] Gas meter, gas per degree day (GAS)

## Default catalog

- [ ] First release, checked with `hacs/action` without exceptions
- [ ] Apply for the default catalog

## Later

- Detect the entities of other integrations, such as OpenTherm Gateway or ViCare
- Several boilers in one card
- Show changes of settings that the boiler reports, such as its waiting time, as marks in the charts

## 1.0

- [ ] No open accessibility or usability requirement without a documented reason
- [ ] Feedback from at least three installations with different boilers

## Definition of done

A change is done when its tests name the requirement, CI is green, the documentation is updated and both languages are complete. A change to the interface also passes the accessibility checks, was looked at in a browser in the states it touches, and leaves [accessibility.md](accessibility.md) correct.
