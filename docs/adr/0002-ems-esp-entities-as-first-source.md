# 2. The MQTT entities of EMS-ESP as the first source

**Status:** accepted, 2026-12-30

**Context.** What exists, checked on 2026-12-30:

| Source | For | Against |
|---|---|---|
| Entities that EMS-ESP creates through MQTT discovery | The way that EMS-ESP itself supports. Counters for all starts, heating and hot water, with long-term statistics. All users can read them | Names and unique IDs depend on settings and version of EMS-ESP |
| REST interface of the gateway | No MQTT needed | The browser would have to reach the gateway, with an address and soon a token in the card. No past |
| Entities of other integrations | Reach more boilers | Each has its own names, many have no counter of starts |

**Decision.** Detect the entities of EMS-ESP by their unique ID. Allow every entity to be set by hand, which opens the card for other boilers. Keep all names in `src/sources/`.

**Consequences.** With EMS-ESP the card works without any option. If EMS-ESP changes its names, detection has to follow; the option by hand works until then. Detection for further integrations can be added later without changing the model.
