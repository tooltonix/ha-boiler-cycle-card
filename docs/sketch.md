# Sketch

What version 0.1 will look like. The boiler and all numbers are invented. The sketch is one file, [sketch/index.html](sketch/index.html): download it and open it in a browser to tap burns, days and buttons, in English or German. It is not the code of the card.

## Phone, 320 px

| Light, 7 days | Dark, 30 days |
|---|---|
| ![Card on a phone, light: rating, state of the boiler, last 24 hours, chart of 7 days and the numbers of today](images/sketch-phone-light.png) | ![The same card, dark, with 30 days](images/sketch-phone-dark.png) |

## Desktop

![Card on a desktop, light, with 30 days: the numbers of the chosen day are next to the chart](images/sketch-desktop-light.png)

![The same card, dark, with 7 days](images/sketch-desktop-dark.png)

## What the sketch changed in the specification

- **RATE-6 is new.** A day with a few long burns and two cycling phases was rated "long burns", because the average hides the short ones. The number of cycling phases now stands next to the rating.
- **DAY-1:** on a phone, 24 hours in one row make a burn of 3 minutes thinner than a pixel. Narrow cards show two rows of 12 hours.
- **DAY-2:** 24 hours cover two dates, so a phase that began yesterday says so.

## Still open

- The colours are fixed here. In the card they come from the theme (THEME-1), and the contrast is checked there (THEME-2).
- The charts have only a name here, not the summary for screen readers that A11Y-18 asks for.
- The visual editor is not part of the sketch.
