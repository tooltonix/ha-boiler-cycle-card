# Accessibility

**Target:** WCAG 2.2 level AA for the whole card and, as far as the card controls it, its visual editor. The requirements are A11Y-* and USE-* in the [specification](spec.md#accessibility), the checks are described in [testing.md](testing.md#accessibility-and-usability).

This page does not claim conformance. It says what was checked, how, and what was not.

## Last check

2026-12-30, version 0.3.0, in Chromium: on the demo with an invented boiler, and in Home Assistant 2026.12.4, there with the visual editor too.

Found and fixed during this check:

- With text at 200 %, tables were wider than the card, labels of the charts ran into each other, and the names in the list of found entities overlapped their values.
- The buttons to step through the days moved by a few pixels when the text between them got another line.
- When finding the boiler failed, screen readers were not told.
- In the visual editor, the field for the boiler had no visible name. Home Assistant gives the name of a device field to screen readers only. It now stands in the line below the field.

## Kinds of check

- **axe:** automatic rules. They find only part of the problems.
- **Keyboard:** tasks with real key presses.
- **Tree:** the accessibility tree that Chromium hands to screen readers, and what its live regions announce. This is **not** a test with a screen reader.
- **Measured:** colours, positions and overlaps in the rendered page.
- **Looked at:** screenshots of the states, seen by the author of the change.
- **Read:** source code or texts, where there is nothing to run.

## What is hard in this card

**Bars narrower than a touch target.** A burn of a few minutes is a very thin bar in 24 hours.

- A tap picks the nearest burn, and previous and next buttons step through them (DAY-3, A11Y-2).
- Each chart is one stop for Tab. Arrow keys, Home and End move within it (A11Y-23, A11Y-1).
- The bars of 30 days are narrow too, and so are twelve weeks or months. The same way of choosing works there (PAST-6).

**Meaning by colour.** Heating, hot water, the rating and missing data must not rely on colour.

- Heating and hot water have separate lanes on the timeline (DAY-1) and also differ by position or pattern (A11Y-12).
- Every level of the rating has a word and a symbol (RATE-2, A11Y-12).
- Times without data are drawn differently from times without a burn (DAY-4).
- The limits in the chart are lines with their names (PAST-2). Bars and lines have enough contrast (A11Y-11) and stay visible with forced colours (A11Y-21).

**Live values.** Temperature and burner power change all the time.

- Their changes and starts of the burner are never announced (A11Y-17).
- Screen readers learn that the boiler becomes unavailable or comes back, and that a range was loaded or failed (A11Y-16).
- New values never move the control that was just used (USE-8), and focus and selected day stay (PERF-4).

**Long time ranges.** Many days and burns are hard to take in without seeing the chart.

- Each chart has a name, one sentence that sums it up, and its data as a table (A11Y-18, PAST-5).
- With large text, a chart may leave out labels of its axis, but not the first and the last (A11Y-13).
- Nothing scrolls sideways at 320 px (A11Y-14).

## Results

"Met" is about the card itself. "HA" means that Home Assistant is responsible for it.

### Perceivable

| Criterion | Level | Result | Check and evidence |
|---|---|---|---|
| 1.1.1 Non-text Content | A | Met | Tree: every icon has a text next to it or in the name of its button, or is hidden. Charts have a name, a sentence and a table. Tests A11Y-12, A11Y-18, A11Y-19 |
| 1.2.1–1.2.5 Audio and video | A, AA | Not applicable | Read: there is no audio or video |
| 1.3.1 Info and Relationships | A | Met | Tree: headings, tables with row and column headers, groups. Test A11Y-18 |
| 1.3.2 Meaningful Sequence | A | Met | Tree: snapshots in `a11y/trees/`. Keyboard: test A11Y-6 |
| 1.3.3 Sensory Characteristics | A | Met | Read: no text refers to a place, a shape or a colour |
| 1.3.4 Orientation | AA | Met | Measured: all states work at 320 × 844 and 320 × 256 px. The card asks only for its width |
| 1.3.5 Identify Input Purpose | AA | Not applicable | Read: there is no input field |
| 1.4.1 Use of Color | A | Met | Test A11Y-12. Heating and hot water have separate lanes and a legend, the rating has a word and a symbol, incomplete days are hatched and named |
| 1.4.2 Audio Control | A | Not applicable | Read: there is no sound |
| 1.4.3 Contrast (Minimum) | AA | Card: met. Editor: **violated by HA** | axe in every state, and measured in four themes, test A11Y-10. In the editor, see [known gaps](#known-gaps) |
| 1.4.4 Resize Text | AA | Met | Measured at 200 % text on phone and desktop, test A11Y-13. Charts leave out labels, but not the first and the last |
| 1.4.5 Images of Text | AA | Met | Read: there are none |
| 1.4.10 Reflow | AA | Met | Measured at 320 px and 320 × 256 px, test A11Y-14 |
| 1.4.11 Non-text Contrast | AA | Met | Measured for bars, limits, icons, borders and the chosen range in four themes, test A11Y-11 |
| 1.4.12 Text Spacing | AA | Met | Measured, test A11Y-15 |
| 1.4.13 Content on Hover or Focus | AA | Not applicable | Read: only `title` tooltips of the browser. Test USE-3: they say nothing that is not available elsewhere |

### Operable

| Criterion | Level | Result | Check and evidence |
|---|---|---|---|
| 2.1.1 Keyboard | A | Met | Keyboard: a task from start to end, test A11Y-1. Arrow keys, Home and End in both charts, test A11Y-23 |
| 2.1.2 No Keyboard Trap | A | Met | Keyboard: Tab leaves the card in both directions, tests A11Y-6 and A11Y-7 |
| 2.1.4 Character Key Shortcuts | A | Not applicable | Read: there are none |
| 2.2.1 Timing Adjustable | A | Not applicable | Read: nothing has a time limit |
| 2.2.2 Pause, Stop, Hide | A | Met | Test A11Y-3: nothing moves. New values appear when Home Assistant has them, which is essential for live data |
| 2.3.1 Three Flashes | A | Met | Read: nothing flashes |
| 2.4.1 Bypass Blocks | A | HA | Read: concerns the page. Each chart is a single stop for Tab |
| 2.4.2 Page Titled | A | HA | Read: concerns the page |
| 2.4.3 Focus Order | A | Met | Keyboard: order equals position, and the focus survives a control that has nothing left to do or is replaced. Test A11Y-6 |
| 2.4.4 Link Purpose | A | Not applicable | Read: there are no links |
| 2.4.5 Multiple Ways | AA | HA | Read: concerns sets of pages |
| 2.4.6 Headings and Labels | AA | Met | Tree and texts, read. Test USE-7 |
| 2.4.7 Focus Visible | AA | Met | Measured: pixels that change with the focus, in four themes, test A11Y-8 |
| 2.4.11 Focus Not Obscured (Minimum) | AA | Met | Keyboard: test A11Y-7 on a phone and in a low window, forwards and backwards |
| 2.5.1 Pointer Gestures | A | Met | Read: there are only taps and scrolling |
| 2.5.2 Pointer Cancellation | A | Met | Read: everything reacts to `click` |
| 2.5.3 Label in Name | A | Met | Tree: test A11Y-19 |
| 2.5.4 Motion Actuation | A | Not applicable | Read: there is none |
| 2.5.7 Dragging Movements | AA | Not applicable | Read: there is none. The charts are sliders for screen readers, but react to a tap and to keys, not to dragging |
| 2.5.8 Target Size (Minimum) | AA | Met | Measured: 44 × 44 px, which is level AAA. Narrow bars are chosen by a tap nearby. Tests A11Y-2, DAY-3 and PAST-6 |

### Understandable

| Criterion | Level | Result | Check and evidence |
|---|---|---|---|
| 3.1.1 Language of Page | A | HA | Read: concerns the page |
| 3.1.2 Language of Parts | AA | Met | Test A11Y-22 |
| 3.2.1 On Focus | A | Met | Keyboard: the tests tab through every control, and nothing changes |
| 3.2.2 On Input | A | Met | Keyboard: choosing a range, a day or a burn changes only what belongs to it, and the control stays where it is. Test USE-8 |
| 3.2.3 Consistent Navigation | AA | HA | Read: concerns sets of pages |
| 3.2.4 Consistent Identification | AA | Met | Texts, read: the same function has the same name |
| 3.2.6 Consistent Help | A | HA | Read: concerns sets of pages |
| 3.3.1 Error Identification | A | Met | Editor: `e2e/editor.spec.ts` enters a wrong value |
| 3.3.2 Labels or Instructions | A | Met | Editor: test A11Y-20 looks for the name of every field |
| 3.3.3 Error Suggestion | AA | Met | Texts, read: every configuration error names the option and what it accepts |
| 3.3.4 Error Prevention | AA | Not applicable | Read: no legal, financial or stored data |
| 3.3.7 Redundant Entry | A | Not applicable | Read: nothing is asked twice |
| 3.3.8 Accessible Authentication | AA | HA | Read: the card has no login |

### Robust

| Criterion | Level | Result | Check and evidence |
|---|---|---|---|
| 4.1.2 Name, Role, Value | A | Met | Tree and axe: test A11Y-19 |
| 4.1.3 Status Messages | AA | Met | Tree: what live regions announce, test A11Y-16. Live values stay silent, test A11Y-17 |

WCAG 2.2 no longer contains 4.1.1.

### Own rules

- A11Y-5: this table is its evidence.
- A11Y-4, A11Y-9, THEME-3 and THEME-4 are about dialogs and panels. The card has none. A test fails if one is added. Fields (A11Y-20) exist only in the visual editor.
- A11Y-21 (forced colours) was simulated in Chromium, but not checked on Windows.

## Known gaps

- **No tests with real screen readers,** voice control, switch devices or a real high contrast mode. Not verifiable with the means of this project. Nobody should conclude that they work.
- **Only Chromium.** Firefox and Safari were not checked.
- **Visual editor, 1.4.3:** in the default dark theme, the labels inside the text fields of Home Assistant have a contrast of 4.34:1 instead of 4.5:1. This was measured with the sister project [ha-zigbee-tree-card](https://github.com/tooltonix/ha-zigbee-tree-card), whose editor has the same fields. axe checks the editor in the light theme only, so that nothing has to be ignored.
- **Themes, 1.4.3 and 1.4.11:** the card uses the colours of the theme. If they are too weak against each other, so is the card.
- **Labels of a chart are left out** with large text, with 30 days and with more than seven weeks, months or years. The step buttons and the table name every day.
