# Shared code

`src/shared/` will contain general code that is not about boilers. It will come from [ha-wifi-tree-card](https://github.com/tooltonix/ha-wifi-tree-card), version 0.6.2 (MIT licence, same owner). See [ADR 5](adr/0005-shared-code.md) for the reasons. Nothing has been copied yet.

Planned:

| File | Used for |
|---|---|
| `localizer.ts` | Texts in several languages |
| `config.ts` | Checks of single options |
| `announcer.ts` | Status messages for screen readers |
| `focus.ts` | Keeping the focus after an update |
| `panel.ts`, `scroll-lock.ts` | Panels and dialogs |
| `card-styles.ts` | Styles of the header, buttons and messages |

Each copied file gets a line here with its origin and every change. Code from anyone else also gets its licence and author.
