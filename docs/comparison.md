# Comparison with similar projects

Read on 2026-12-30: README and source of the versions below. **None of them was installed or tried**, so this says what they describe, not how well it works. All four have the MIT licence. We take ideas, never code, and say where they come from. If something here is wrong or outdated, please open an issue.

| Project | Version | Kind | Focus |
|---|---|---|---|
| [Boiler Monitoring](https://github.com/sandreialexandru/Boiler-Monitoring-for-Home-Assistant) | 1.11.0 | Integration with a card | Any gas boiler: cycles, condensing, heating curve, comfort, heat loss |
| [Junkers EMS](https://github.com/rolhan95/junkers-ems-homeassistant) | 0.1.1 | Integration | Junkers boilers through the REST interface of EMS-ESP, also with control |
| [EMS-ESP Boiler Monitor](https://github.com/vsajer/ems-esp-boiler-monitor) | 1.5.0 | Integration with a panel and cards | Live view with an editable drawing of the heating system |
| [Gas Boiler Card](https://github.com/halupa-lab/gas-boiler-card) | 0.8.4 | Three cards | Live values, graph and log of a Bosch boiler with EMS-ESP |

## What we learned from each

| Idea | From | Here |
|---|---|---|
| Timeline of the burns of the last 24 hours, with values on tap | Boiler Monitoring | DAY-1, DAY-3 |
| Median instead of only an average | Boiler Monitoring | NUM-6, both |
| Hot water is not short cycling | Boiler Monitoring | NUM-7, RATE-4 |
| Leave out what needs a missing entity | Boiler Monitoring | SRC-4 |
| Explain every number in plain language | Boiler Monitoring | USE-9 |
| Compare the time before and after a change, adjusted for weather | Boiler Monitoring describes it as a method by hand | COMP-1 to COMP-4 |
| Trust the counters of the boiler, not the observation | Junkers EMS | NUM-1 |
| Time without data is unknown, not zero. Counters can start again | Junkers EMS | NUM-4, NUM-5 |
| Read-only by default | Junkers EMS | SAFE-1, without the exception |
| Find the entities by their unique ID, also with older names | EMS-ESP Boiler Monitor | SRC-1 |
| Demo with several situations | EMS-ESP Boiler Monitor | Demo with several invented boilers |
| Days, months and years from the long-term statistics, back and forward | Gas Boiler Card | PAST-1, PAST-4 |
| A missing value is "–", never 0 | Gas Boiler Card | NUM-5 |
| Say when the connection to the boiler is lost, and keep the past | Gas Boiler Card | NOW-3 |

## What is different here

As far as we read, none of the four offers these together:

| | Boiler Monitoring | Junkers EMS | EMS-ESP Boiler Monitor | Gas Boiler Card | Here |
|---|---|---|---|---|---|
| Works without an integration of its own | no | no | no | yes | yes |
| Finds the entities of EMS-ESP by itself | no, chosen in a form | not needed, reads the gateway | yes | no, set in YAML | SRC-1 |
| Starts from before its installation | no, collects its own data | no, collects its own data | the current count only | no, hours per mode only | NUM-1 |
| Rates short cycling | yes, by restarts | no, shows numbers | no | no | RATE-1 to RATE-5 |
| Heating and hot water apart in all numbers | hot water is left out | no | no | yes, for hours | NUM-7 |
| Names burns that were too short to be recorded | estimates them from the flow temperature | not needed, uses counters | no | no | NUM-8 |
| Compares two periods | by hand | no | gas, two weeks | no | COMP-1, version 0.2 |
| Languages of the interface | English, Romanian | English, German | several | Ukrainian | English, German |
| Documented accessibility target | not found | not found | not found | not found | [accessibility.md](accessibility.md) |

## What the others do better

- **Boiler Monitoring** knows far more about the house: condensing, comfort, a recommended heating curve, heat loss, warm-up times and alerts. Whoever wants to tune a heating curve is better off there.
- **Junkers EMS** needs no MQTT and can lock the boiler, for example next to a heat pump.
- **EMS-ESP Boiler Monitor** draws the heating system.
- **Gas Boiler Card** shows the graph of all temperatures and a log of modes and faults.

These cards and integrations can be used side by side.
