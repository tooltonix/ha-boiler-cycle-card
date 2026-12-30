# 6. Own charts in SVG, no chart library

**Status:** accepted, 2026-12-30

**Context.** The card needs three simple charts: a timeline of burns, bars per day, and minutes per start per day. Home Assistant uses a large chart library, but does not offer it to cards as a stable interface. A bundled library would exceed the size limit (PERF-3). Many draw on a canvas, where keyboard, screen readers and forced colours need extra work.

**Decision.** Draw the charts as SVG with Lit.

**Consequences.** Every bar is an element that can have a name, a focus and a colour from the theme. The axis, labels and choosing a bar have to be written and tested by us. Zooming and free time ranges are not planned; whoever needs them has the history page of Home Assistant.
