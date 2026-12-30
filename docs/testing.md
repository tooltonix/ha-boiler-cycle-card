# Testing

Status: 2026-12-30. All layers exist except the end-to-end tests, which are the next step ([roadmap](roadmap.md)).

## Test-driven workflow

1. Pick a requirement from [spec.md](spec.md).
2. Write a failing test whose title starts with its ID, for example `NUM-4: a counter that starts again never gives a negative number`.
3. Write the smallest code that passes.
4. Refactor with green tests.

A bug fix starts with a test that reproduces the bug.

Strict test-first applies to logic and behaviour. Pure styling is looked at in the browser instead.

## Layers

| Layer | Tool | Covers | Runs |
|---|---|---|---|
| Unit | Vitest | Sources, burns, days, rating, cycling phases, calendar, configuration, translations | CI |
| Property-based | fast-check | Random counters and histories: no negative numbers, starts per day add up to the starts of the period, burns never overlap, same result for any order of messages | CI |
| Component | Vitest browser mode | Rating, live state, timeline, charts, day details, tables, messages, visual editor, keyboard, escaping | CI |
| End-to-end | Playwright | Full path with a real Home Assistant | CI |
| Accessibility | Playwright with axe on the demo page | Every state of the card in both themes and languages: axe, keyboard, accessibility tree, reflow, text size, contrast, forced colours | CI |

Time gets its own tests (NUM-3): days with 23 and 25 hours, and a browser in another time zone than Home Assistant. The model gets the current time as an argument, so no test depends on the clock.

There will be no automatic comparisons of screenshots. Most tests belong in the first two rows. End-to-end tests are slow, so they cover a few complete journeys only.

## Accessibility and usability

axe finds only part of the problems. Each requirement (A11Y-*, USE-*, THEME-*) therefore has a fixed place where it is checked:

| Check | Where | Requirements |
|---|---|---|
| Texts: both languages complete, length | Unit | I18N-1, USE-7 |
| Roles, states, focus after an action, status messages | Component or Accessibility | A11Y-1, A11Y-6, A11Y-16, A11Y-17, A11Y-19 |
| One Tab stop per chart, arrow keys, Home and End | Component and Accessibility | A11Y-23 |
| The focused control is not covered | Accessibility | A11Y-7 |
| Size of touch targets, choosing narrow bars by tap | Accessibility | A11Y-2, DAY-3, PAST-6 |
| axe in every state, light and dark | Accessibility | A11Y-2, A11Y-5, A11Y-10 |
| Contrast of text, bars, lines, icons, borders and focus, measured from the rendered colours in four themes. Text too, because axe skips it on layered backgrounds | Accessibility | A11Y-8, A11Y-10, A11Y-11, USE-2, THEME-2 |
| Font of the theme | Accessibility | THEME-5 |
| No dialogs, panels or fields, so their rules have nothing to apply to | Unit | A11Y-4, A11Y-9, A11Y-20, THEME-3, THEME-4 |
| Heating and hot water, and the levels of the rating, without colour | Component | A11Y-12 |
| Accessibility tree as a fixed snapshot | Accessibility | A11Y-18, A11Y-19 |
| 320 px, 320 × 256 px, 200 % text, text spacing | Accessibility | A11Y-13 to A11Y-15 |
| Forced colours, reduced motion | Accessibility | A11Y-3, A11Y-21 |
| Messages, tooltips, layout jumps, way back to today, explanations of terms | Accessibility | USE-3 to USE-6, USE-8, USE-9 |
| Every colour comes from the theme. Every finished requirement has a test with its ID in the title | Unit | USE-1, THEME-1, all |
| axe, keyboard, visual editor and language in a real Home Assistant | End-to-end | A11Y-1, A11Y-2, A11Y-20, A11Y-22 |
| Working through typical tasks in a browser, and looking at screenshots of the changed states | By hand, by the author of the change | USE-*, A11Y-12, A11Y-13, A11Y-21 |

**When it is required**

- Every change to the interface: all automatic checks, plus the last row for the states it touches. The pull request names the states and what was found.
- A new view, panel or dialog: add its states to the automatic checks in the same pull request.
- Before a release with changes to the interface: update the date and the results in [accessibility.md](accessibility.md).

**What the checks must not depend on:** the check by hand is done by whoever makes the change, a person or an AI agent, in a normal browser. No step needs a second person, a real phone or a real screen reader. What can only be checked that way is listed as "not verifiable" in accessibility.md. It is never assumed to work.

**Files:** `a11y/states.ts` brings the demo page into every state. A new state goes there, and the checks with axe, for contrast and for text that is cut off or overlaps include it. `a11y/trees/` holds the accessibility trees. After an intended change, update the snapshots and read the difference like code.

**No simulated screen reader:** it would interpret the page with its own rules. The checks read the accessibility tree of the browser instead, which real screen readers use too, and record what live regions announce.

A rule is never switched off and no exception is added to make a check pass. What cannot be fixed becomes a known gap with its reason.

## End-to-end setup

Docker Compose will start one Home Assistant with a test configuration and one MQTT broker. A small script sends MQTT discovery messages in the format of EMS-ESP for an invented boiler. Home Assistant creates the entities through its MQTT integration. During setup, the script imports long-term statistics with invented values through `recorder/import_statistics`, as administrator. History cannot be imported this way, so the burns in the history are those the script sends itself. No boiler and no gateway is needed, and none is ever contacted.

Journeys:

1. A read-only user sees the card without any option (SRC-1, SRC-6).
2. A renamed entity is still found (SRC-1).
3. The numbers of today are complete up to now (NUM-2).
4. The boiler becomes unavailable: the card says so (NOW-3).
5. A day is chosen by keyboard (PAST-3, A11Y-1).
6. A chart shows its data as a table (PAST-5).
7. The visual editor lists found and missing entities (SRC-4).
8. The interface is set to German (I18N-1).

They will run in a phone-sized window, together with axe and keyboard checks. Each run starts with a fresh instance, because the setup creates the users. Tests wait for visible conditions, never for fixed times.

## Fixtures

`test/fixtures/home.ts` invents a boiler and everything Home Assistant would answer about it: counters, history, statistics and the registry. The component tests, the demo and the accessibility checks use it. It has long and short burns, days with cycling phases, a day with a gap and a day without data. Its scenes cover what can be missing or go wrong, for example no connection, disabled entities or several boilers.

Counter resets, burns too short to be recorded (NUM-8) and long or short days are written in the tests themselves.

Never commit data of a real home.

## CI

Today:

| Trigger | Jobs |
|---|---|
| Pull request and push to `main` | `check`: links and requirement IDs in the documentation, type check, lint, unit, property-based and component tests with coverage, build, bundle size, build of the demo, accessibility checks |

With the release, the same jobs as in the sister project:

| Trigger | Jobs |
|---|---|
| Pull request and push to `main` | Type check, lint, unit, property and component tests, build, bundle size, build of the demo, accessibility checks, end-to-end on the minimum and the current stable Home Assistant |
| Pull request, except from forks | Marketplace check (`hacs/action`) |
| Release | Unit tests, build, bundle size, then the Marketplace check on the new release |
| Weekly | Marketplace check |

Coverage must be at least 95 % of branches in the pure code: `src/model`, `src/sources`, `src/i18n`, `src/ha`, `src/config.ts` and the functions in `src/shared` that do not draw. There is no overall coverage target, because it rewards the wrong tests.
