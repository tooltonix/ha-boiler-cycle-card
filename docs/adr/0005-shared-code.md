# 5. Shared code is copied, also for the third card

**Status:** accepted, 2026-12-30

**Context.** Texts, focus handling, panels and styles are the same in both sister projects, which copy them ([decision there](https://github.com/tooltonix/ha-wifi-tree-card/blob/main/docs/adr/0005-shared-code.md)). That decision says that the question comes up again with a third card. This is the third card.

A package would mean one place for a fix, but also its own releases and tests, and an update in three projects for every change. The two existing cards are lists, this one consists of charts. We do not know yet which parts fit all three.

**Decision.** Copy once more, only the files that are needed, into `src/shared/`. [shared-code.md](../shared-code.md) names origin and changes. Decide about a package after version 0.1, when it is clear which files are the same in all three cards.

**Consequences.** Until then, a fix has to be carried over by hand to up to three projects. The folder stays free of anything about boilers, so it can become a package without changes.
