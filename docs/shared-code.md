# Shared code

`src/shared/` contains general code that is not about boilers. Most of it comes from [ha-wifi-tree-card](https://github.com/tooltonix/ha-wifi-tree-card), version 0.6.2 (MIT licence, same owner). See [ADR 5](adr/0005-shared-code.md) for the reasons.

| File | From | Changes |
|---|---|---|
| `localizer.ts` | `src/shared/localizer.ts` | Also dates, times, lists and lengths of time. The time zone and the 12 or 24 hour clock are arguments. With 12 hours, no zero in front |
| `config.ts` | `src/shared/config.ts` | Without the check for switches, which no option needs |
| `announcer.ts` | `src/shared/announcer.ts` | None |
| `focus.ts` | `src/shared/focus.ts` | None |
| `base-styles.ts` | `src/shared/card-styles.ts` | Written anew after its example: header, buttons, messages, tables, text for screen readers |
| `chart.ts` | | New. The frame of a chart: one stop for Tab, arrow keys, a tap chooses the nearest item |

Each copied file gets a line here with its origin and every change. Code from anyone else also gets its licence and author.
