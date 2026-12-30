# Accessibility

**Target:** WCAG 2.2 level AA for the whole card and, as far as the card controls it, its visual editor. The requirements are A11Y-* and USE-* in the [specification](spec.md#accessibility), the checks are described in [testing.md](testing.md#accessibility-and-usability).

This page does not claim conformance. Status: 2026-12-30. **Nothing is built, and nothing is checked.**

## Kinds of check

These are planned:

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
- The bars of 30 days are narrow too. The same way of choosing works there (PAST-6).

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

The table with a result for each WCAG 2.2 criterion comes with version 0.1 (see the [roadmap](roadmap.md)).

## Known gaps

These are known in advance.

- **No tests with real screen readers,** voice control, switch devices or a real high contrast mode. Not verifiable with the means of this project. Nobody should conclude that they work.
- **Only Chromium.** Firefox and Safari will not be checked.
- **Themes, 1.4.3 and 1.4.11:** the card uses the colours of the theme. If they are too weak against each other, so is the card.
