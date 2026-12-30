# 1. Build a dashboard card, not an integration

**Status:** accepted, 2026-12-30

**Context.** Three of the four [similar projects](../comparison.md) are integrations. An integration runs all the time, so it can collect data of its own, send alerts and offer sensors for automations. A card runs in the browser, only while someone looks at it. For the question "does my boiler short-cycle", the data already exist: the boiler counts its starts, and Home Assistant keeps the count.

**Decision.** Build a card only.

**Consequences.** There is nothing to set up and no restart, and the past is visible right away. The card cannot send alerts and cannot offer sensors. Whoever needs those is better served by an integration. What Home Assistant did not record, the card cannot show.
