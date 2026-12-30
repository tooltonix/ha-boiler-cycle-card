# Specification

Status: 2026-12-30, approved. Versions 0.1 to 0.4 are built. The [sketch](sketch.md) was the plan for its look. The order of the work is in the [roadmap](roadmap.md); requirements marked with a version come later. Requirement IDs are stable, and tests refer to them. The IDs A11Y-*, USE-*, THEME-* and I18N-* mean the same as in the sister projects [ha-wifi-tree-card](https://github.com/tooltonix/ha-wifi-tree-card) and [ha-zigbee-tree-card](https://github.com/tooltonix/ha-zigbee-tree-card).

## 1. Problem

A gas boiler that starts its burner dozens of times a day, for a few minutes each time, wears out faster and wastes gas. This is called short cycling. The boiler counts its starts and its burner minutes itself, and Home Assistant keeps both for years. But a number like "312,408 starts" says nothing. Whoever wants to know whether the boiler cycles, when, and whether a changed setting helped has to build helpers, templates and charts first.

## 2. Goals and non-goals

**First the facts.** Version 0.1 analyses the current state: what EMS-ESP reports and what Home Assistant has recorded of it. It describes and rates, but does not explain or advise. Comparing (0.2) and likely causes (0.3) build on that.

**Goals**

- Answers three questions at a glance: Does my boiler short-cycle? When? Is it getting better?
- Works right after installation, without helpers, templates or YAML, for a boiler connected through [EMS-ESP](https://emsesp.org).
- Shows the past from the first day on, as far back as Home Assistant has data.
- Keeps heating and hot water apart, because short burns for hot water are normal.
- Honest about gaps, estimates and rules of thumb.
- Readable at 320 px width, and usable by everyone who can sign in to Home Assistant.

**Non-goals for 1.0**

- Controlling anything. The card never writes to the boiler, not even as an option.
- An own integration or own stored data ([ADR 1](adr/0001-dashboard-card-not-integration.md)).
- Recommending a heating curve, or calculating the heat loss of a house. [Boiler Monitoring](https://github.com/sandreialexandru/Boiler-Monitoring-for-Home-Assistant) does that.
- A drawing of the heating system.
- Heat pumps. Their compressor follows other rules.
- Notifications.
- Replacing a heating engineer. The card is no safety device.

## 3. Terms

| Term | Meaning here |
|---|---|
| Start | The burner ignites. Counted by the boiler |
| Burn | The time from a start until the flame goes out |
| Pause | The time between two burns |
| Minutes per start | Burner minutes divided by starts, for any period |
| Short burn | A burn shorter than `thresholds.short_burn` |
| Cycling phase | At least four short burns for heating in a row, with pauses shorter than `thresholds.short_pause` between them |
| Counter | An entity whose value only rises, such as the number of starts |

## 4. Requirements

### Data sources

| ID | Requirement |
|---|---|
| SRC-1 | The card finds the entities of EMS-ESP by itself. It looks for their unique ID, never for the entity ID or the name, so renamed and translated entities work. It knows the formats "single instance" and "multiple instances" of EMS-ESP, each with the current names and those from before version 3.6.5. |
| SRC-2 | With several boilers, the card uses the first one and says so. `device` chooses one. |
| SRC-3 | Every entity can be set by hand under `entities`. This also makes boilers work that do not use EMS-ESP, if they have the entities. A choice by hand wins over what was found. |
| SRC-4 | Needed is a counter of starts or an entity that says whether the burner is on. Everything else is optional. What needs a missing entity is left out, without an empty section. While the dashboard is edited, the card lists what was found and what is missing. |
| SRC-5 | Without a counter of starts, the card counts the burns in the history. It then says that very short burns can be missing and that the view ends where the history ends. |
| SRC-6 | It works for all users, including read-only ones. No request needs administrator rights. |
| SRC-7 | Only `src/sources/` knows names of EMS-ESP. A further source can be added without changing the model or the interface. |
| SRC-8 | Unknown, missing or damaged values never cause an error card. A value that cannot be read counts as missing. |
| SRC-9 | An entity that is disabled in Home Assistant, or whose counter has no long-term statistics, is named together with the step that fixes it. |

### Numbers

| ID | Requirement |
|---|---|
| NUM-1 | Numbers of starts and burner minutes come from the counters of the boiler, through the long-term statistics. Single burns come from the history. The card never mixes the two in one number ([ADR 3](adr/0003-counters-count-history-shows.md)). |
| NUM-2 | The current day is complete up to now: the statistics up to their last entry, plus the difference to the current value of the counter. |
| NUM-3 | Days, weeks, months and years follow the time zone of Home Assistant, not that of the browser. Days with 23 or 25 hours are correct. |
| NUM-4 | A counter that starts again at zero, or falls a little for a moment, never leads to a negative number or a huge jump. |
| NUM-5 | A day without any data shows "–", never 0. A day with a gap is marked as incomplete and is not rated. The first day of a record counts as incomplete. |
| NUM-6 | Minutes per start is the average from the counters, because it exists for every period. The median of the burns is shown in addition where there is history, because one long burn hides many short ones in an average. |
| NUM-7 | If counters for heating and hot water exist, all numbers are shown for both. A burn counts as hot water if the boiler reported hot water for more than half of it. |
| NUM-8 | If the counter has more starts than the history has burns, the day says how many were too short to be recorded. |
| NUM-9 | A burn that was running when the history starts or when the data were interrupted is marked as cut off. Its length is not used for the median or for finding short burns. |

### Rating

| ID | Requirement |
|---|---|
| RATE-1 | One sentence at the top rates heating for today and gives the numbers behind it, for example "Long burns: 24 starts for heating, 14 minutes each". Until 5 starts for heating have happened today, it rates yesterday and says so. |
| RATE-2 | The rating uses the minutes per start for heating: **long burns**, **rather short burns**, **short cycling**. The limits are in [section 6](#6-limits). Each level has a word and a symbol, not only a colour. |
| RATE-3 | Days with fewer than 5 starts for heating are not rated, because a few starts say nothing. |
| RATE-4 | Hot water alone is never rated as short cycling. If the counters cannot tell heating from hot water, the rating covers both and says so. |
| RATE-5 | The card says that the limits are rules of thumb. The wording states likelihood, never certainty, and never a promise to save gas. |
| RATE-6 | If the history of a day has cycling phases, their number stands next to the rating of that day. A few long burns raise the average, so a day can count as "long burns" and still have cycling phases. |

### Now

| ID | Requirement |
|---|---|
| NOW-1 | The card shows what the boiler does: heating, hot water, burner off, or not known. For a running burn it shows since when. |
| NOW-2 | If they exist, it shows burner power and flow temperature with its target. |
| NOW-3 | If the entities are unavailable, the card says so and since when. The past stays visible. |

### Last 24 hours

| ID | Requirement |
|---|---|
| DAY-1 | A timeline shows each burn of the last 24 hours as a bar with its real length and position. Heating and hot water have separate lanes. If the timeline is narrower than 560 px, it is split into two rows of 12 hours, because a burn of 3 minutes would otherwise be thinner than a pixel. |
| DAY-2 | Cycling phases are marked on the timeline and listed below it as text, for example "13:10 to 15:40: 9 short burns, about 3 minutes each". The newest comes first, and a phase that began yesterday says so. |
| DAY-3 | Tapping or focusing a burn shows start, length, the pause before it and what it was for. Very narrow bars can be reached too: a tap picks the nearest burn, and previous and next buttons step through them. |
| DAY-4 | Times without data are drawn differently from times without a burn. |

### Past days

| ID | Requirement |
|---|---|
| PAST-1 | A chart shows one bar per day for the last 7 or 30 days: the starts, split into heating and hot water. Below it, aligned to the same days, is a second chart with the minutes per start for heating. There is never a second scale in one chart. |
| PAST-2 | The second chart shows the limits of the rating as lines with their names. |
| PAST-3 | Selecting a day shows its numbers: starts, burner minutes and minutes per start, each for heating and hot water, plus the rating. As long as the history has the day, it also shows its timeline and its cycling phases. |
| PAST-4 | The same chart shows weeks, months or years, twelve at a time, as far back as Home Assistant has recorded the counters. Buttons go back and forward. The bars show the average per day, because only that makes a running month comparable with a full one; the details also have the totals. Days without complete data are left out of the average, and the card says how many days have data. Weeks begin on the day set in the user's profile. |
| PAST-5 | Each chart has the same data as a table, one tap away. |
| PAST-6 | With 30 days on a phone, a bar is narrower than a finger. A tap anywhere in the chart picks the nearest day, and previous and next buttons of full size step through the days (A11Y-2). |

### Compare

| ID | Requirement |
|---|---|
| COMP-1 | The card compares the last 7 or 30 finished days with as many days before: starts per day, minutes per start, burner time per day, each for heating. One sentence says what is different. |
| COMP-2 | A day can be chosen as the day of a change, such as a new heating curve: with a button in the details of a day, or for good with the option `change`. The card then compares up to 30 days before and after it, equally many on each side, without the day itself. |
| COMP-3 | With an outdoor sensor, both average temperatures are shown. If they differ by more than 3 °C (5.4 °F), the card says that the weather alone may explain the difference. Without a sensor, it says that the weather matters too. |
| COMP-4 | Incomplete days are left out, and the card says how many days are left on each side. |

### Likely causes

| ID | Requirement |
|---|---|
| CAUSE-1 | Below each cycling phase, the card says in a few words what was seen in it. Below the list, it explains each likely cause once and says what to check. It names only what the recorded data support; otherwise it says that the data show no cause. The most likely cause comes first. |
| CAUSE-2 | Four causes can be recognised. (1) Hot water ended at most 15 minutes before the phase. (2) In at least three of four burns, the flow temperature came within 1 °C of its target, although each burn lasted only minutes: the boiler makes more heat than the radiators take. The card adds the power of the burner. (3) The outdoor sensor showed 10 °C or more. (4) All pauses have the same length, give or take a minute, which is typical of a fixed waiting time. |
| CAUSE-3 | A next step says what to look for, and never tells anyone to open the boiler or to change a setting for heating engineers. |

Rules: every rule is a pure function with its own tests, without AI. The temperatures and the power come from the history of Home Assistant, and only for the phases that are shown. The limits were checked with the history of one real boiler: it stopped between 0.6 °C below and 0.8 °C above its target, so a rule that waits for the flow to be clearly above the target would never have been true.

### Gas

| ID | Requirement |
|---|---|
| GAS-1 | With a gas meter under `entities.gas`, days, weeks, months, years and the comparison show the gas used, in the unit of the meter. It counts heating and hot water together, and the card says so. |
| GAS-2 | With an outdoor sensor too, gas per degree day makes days with different weather comparable. Degree days are G20/15, as usual in Germany: 20 °C minus the average temperature outside, on days below 15 °C. For several days, the card divides the sums. The comparison says how much more or less gas per degree day was used, but calls less than 3 % the same. The formula is explained in the card. |
| GAS-3 | The energy that EMS-ESP reports for a gas boiler is never shown as consumption. EMS-ESP calculates it from the burner power and a rated power that the user enters. For one boiler we compared, it was about a quarter above the gas meter, day after day. |

### Safety and privacy

| ID | Requirement |
|---|---|
| SAFE-1 | The card only reads. It calls no Home Assistant action and changes nothing in Home Assistant or the boiler. A test fails if the code contains such a call. |
| SAFE-2 | Names and states are rendered as text, never as HTML. |
| SAFE-3 | The card makes no requests to third parties and has no telemetry. It stores nothing in the browser: a day chosen for a comparison is forgotten when the page is loaded again, unless it is in the configuration. |
| SAFE-4 | It never judges whether a boiler is safe, and never hides or explains away a fault code. |

### Accessibility

The target is [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA for the whole card, in every view and state, and for the visual editor as far as the card controls it. This is also the bar that [Home Assistant sets for itself](https://contributors.home-assistant.io/design/foundations/accessibility/). Level AAA applies only where a requirement says so.

[accessibility.md](accessibility.md) lists the result for each WCAG criterion. Numbers in brackets are WCAG success criteria. Requirements marked *own rule* go beyond WCAG and Home Assistant's guidelines.

| ID | Requirement |
|---|---|
| A11Y-1 | All functions work by keyboard with a visible focus. This includes choosing a day in a chart and a burn on the timeline. |
| A11Y-2 | Touch targets are at least 44 × 44 px (2.5.5, AAA). Automated checks find no WCAG 2.2 AA violations in light and dark themes. |
| A11Y-3 | Animations, such as a pulsing burn or a sliding panel, respect `prefers-reduced-motion`. |
| A11Y-4 | Dialogs are native modal dialogs with a name. The page behind them cannot be reached by keyboard and does not scroll. A dialog never opens again by itself, and closes if the card leaves the page. |
| A11Y-5 | Every WCAG 2.2 criterion of level A and AA is met, or accessibility.md names the gap and its reason. "The automated check finds nothing" is not proof on its own. The automated check covers every state of the card, not only the first view. |
| A11Y-6 | The focus follows the visual order, top to bottom (2.4.3), and Tab leaves the card again (2.1.2). If a focused control disappears, the focus moves to a control that is still there, never to the start of the page. |
| A11Y-7 | The focused control is never covered by other content, such as a bar at the bottom of the card (2.4.11). *Own rule:* it is fully visible, not only in part. |
| A11Y-8 | The focus indicator is at least 2 px thick and has a contrast of at least 3:1 to what is next to it (1.4.11). |
| A11Y-9 | Every dialog and panel has a role, a name and a visible close button (4.1.2). The focus moves into it when it opens and back to the control that opened it when it closes, unless the user chose to go elsewhere. Esc, the close button and a tap next to it close it. Closing never discards input. |
| A11Y-10 | Text has a contrast of at least 4.5:1, large text 3:1 (1.4.3). This includes labels in charts and days that are marked as incomplete. |
| A11Y-11 | Icons with a meaning, bars, lines of limits, borders of input fields and the look of states such as "selected" have a contrast of at least 3:1 to what is next to them (1.4.11). Disabled controls are exempt. |
| A11Y-12 | Colour is never the only signal (1.4.1): heating and hot water also differ by position or pattern, and every level of the rating has a word and a symbol. |
| A11Y-13 | With text at 200 %, by zoom or by larger text alone, nothing overlaps or gets cut off, and all functions stay usable (1.4.4). A chart may leave out labels of its axis, but not the first and the last. |
| A11Y-14 | At a width of 320 px, and at 320 × 256 px (400 % zoom on a small desktop screen), nothing scrolls sideways and all functions stay usable (1.4.10). This includes panels and dialogs. |
| A11Y-15 | With the text spacing of 1.4.12, nothing overlaps or gets cut off. |
| A11Y-16 | Screen readers learn about results without a change of focus (4.1.3): the boiler becomes unavailable or comes back, a new range is loaded, or loading failed. |
| A11Y-17 | Changes of live values, such as temperature or burner power, are never announced. Neither is a start of the burner. |
| A11Y-18 | The structure is available without seeing it (1.3.1, 1.3.2): title and sections are headings, numbers are a list of terms and values, and each chart has a name, one sentence that sums it up, and its data as a table (PAST-5). |
| A11Y-19 | Every control has a role and a name that contains its visible text (2.5.3, 4.1.2). States that are visible are also exposed: selected day, chosen range, incomplete day. |
| A11Y-20 | Every input field has a visible label that does not disappear while typing (3.3.2). A placeholder is not a label. |
| A11Y-21 | With forced colours, such as the Windows contrast themes, bars, lines, states, focus and the edges of buttons and dialogs stay visible. *Own rule.* |
| A11Y-22 | If the card uses another language than the page, its content carries the right `lang` (3.1.2). All words of the card are then in that language. |
| A11Y-23 | A chart is one stop for the Tab key. Arrow keys, Home and End move within it. *Own rule.* |

### Usability

These are our own rules. Where Home Assistant has a guideline, the rule links to it.

| ID | Requirement |
|---|---|
| USE-1 | The card looks and behaves like Home Assistant: `ha-card`, Material Design Icons through `ha-icon`, sentence case, and [theme variables](https://contributors.home-assistant.io/design/foundations/color/) for every colour. Fixed colours are only fallbacks and the shade behind dialogs. |
| USE-2 | The card works with any theme, see [Themes](#themes). |
| USE-3 | The phone comes first: every function works at 320 px with one finger. Nothing is reachable by hover only, so whatever a tooltip says is also available by tapping or as text. |
| USE-4 | Without any option the card shows the boiler, or says what is missing. |
| USE-5 | [Empty](https://contributors.home-assistant.io/design/patterns/empty-states/), [loading](https://contributors.home-assistant.io/design/patterns/loading/) and [error](https://contributors.home-assistant.io/design/patterns/errors/) states say what is going on and, if the user can do something, what. The card never says that there were no starts while data are only missing. |
| USE-6 | The chosen range and day are visible without opening anything, and one control leads back to today. |
| USE-7 | Texts are short: a button label has at most 30 characters without inserted names and numbers, a sentence at most 20 words. Both languages. |
| USE-8 | The layout does not jump: new live values, loading, selecting a day or changing the range never move the control that was just used. |
| USE-9 | Every term that not everyone knows, such as short cycling or cycling phase, is explained in one or two sentences, one tap away. |

### Themes

Every theme for Home Assistant sets the same variables. The card supports themes through these variables only, never through the name of a theme.

| ID | Requirement |
|---|---|
| THEME-1 | Every colour comes from a theme variable or is mixed from them. Fixed colours are only fallbacks and the shade behind dialogs. |
| THEME-2 | If the colours of a theme have enough contrast to each other, so have those of the card: 4.5:1 for text, 3:1 for graphics. Checked in the default light and dark theme, in a theme with its own colours and in one with translucent cards. |
| THEME-3 | With translucent cards, as in "glass" themes, nothing shines through panels, dialogs and badges. The card itself stays translucent, as the theme intends. This also holds if the page colour is transparent. |
| THEME-4 | Panels and dialogs use `--ha-dialog-surface-background` if the theme sets it, otherwise the card colour, like the dialogs of Home Assistant. |
| THEME-5 | All text uses the font of the theme. Text sizes, and the round corners of buttons, panels and dialogs, are fixed on purpose: they belong to the layout that A11Y-13 to A11Y-15 check. |

### Language

| ID | Requirement |
|---|---|
| I18N-1 | English and German are included, with all visible texts and accessible names. This includes configuration errors, the card picker and the visual editor. Other languages fall back to English. |
| I18N-2 | Dates, times and numbers use the platform's `Intl` functions and the settings of the user in Home Assistant, such as the 24-hour clock and the first day of the week. |
| I18N-3 | Lengths of time are written as "2 h 14 min", never as decimal hours. Temperatures and differences use the unit of Home Assistant. |

### Performance

| ID | Requirement |
|---|---|
| PERF-1 | State changes of entities that the card does not use cause no re-render. |
| PERF-2 | 10 days of history with 200 burns a day are evaluated in under 100 ms on the CI runner. |
| PERF-3 | The bundle is at most 60 kB gzipped, including Lit. |
| PERF-4 | An update with new data loses neither the focus nor the scroll position nor the selected day. |
| PERF-5 | The card asks for history and statistics when it becomes visible, and then only for what is new, at most every 5 minutes. Without being visible, it asks for nothing. |

## 5. Configuration

```yaml
type: custom:boiler-cycle-card
```

No option is required with EMS-ESP.

| Option | Type | Default | Description |
|---|---|---|---|
| `title` | string | "Boiler" (translated) | Card title |
| `device` | string | detected | Boiler device, if there are several (SRC-2) |
| `language` | string | from Home Assistant | Override the language |
| `range` | number | `7` | Days in the chart at the start: `7` or `30` |
| `change` | date | none | Day of a change, for example `2026-01-31`. The card compares the days before and after it (COMP-2) |
| `entities.starts` | string | detected | Counter of all burner starts |
| `entities.minutes` | string | detected | Counter of all burner minutes |
| `entities.heating_starts`, `entities.heating_minutes` | string | detected | The same for heating only |
| `entities.dhw_starts`, `entities.dhw_minutes` | string | detected | The same for hot water only |
| `entities.burner` | string | detected | Burner on or off |
| `entities.dhw_active` | string | detected | Hot water on or off |
| `entities.power` | string | detected | Current burner power in % |
| `entities.flow`, `entities.flow_target` | string | detected | Flow temperature and its target |
| `entities.outdoor` | string | none | Outdoor temperature, for the comparison and the likely causes. Never detected, because the sensor of a boiler is often missing or in the sun |
| `entities.gas` | string | none | Gas meter with long-term statistics. Never detected (GAS-3) |
| `thresholds.long_burn` | number | `10` | Minutes per start from which burns are long |
| `thresholds.short_burn` | number | `5` | Minutes per start below which the card says short cycling |
| `thresholds.short_pause` | number | `10` | Minutes below which a pause belongs to a cycling phase |

- All options are editable in the dashboard's visual editor.
- Invalid values (for example `short_burn` above `long_burn`) raise a clear configuration error.
- An option that belongs to a later version is not accepted before that version.

## 6. Limits

| Level | Minutes per start, heating | In other words |
|---|---|---|
| Long burns | 10 or more | at most 6 starts per hour of burning |
| Rather short burns | 5 to under 10 | 6 to 12 |
| Short cycling | under 5 | more than 12 |

There is no standard for these numbers. What we found, read on 2026-12-30:

- A [white paper of a boiler manufacturer](https://rfmacdonald.com/?p=10903) recommends two to three cycles per hour and calls five or fewer acceptable in practice.
- [Heating engineers in a forum](https://forum.heatinghelp.com/discussion/131491/defining-a-boiler-short-cycle) name 10 minutes on and 10 minutes off as a minimum, others 15 to 20 minutes. One says that there is no defined time.

The defaults take the 10 minutes from there. The limit of 5 minutes is our own choice. Both can be changed, because boilers differ: one that cannot reduce its power far has to stop more often in mild weather. How the numbers of a boiler change matters more than their level.

## 7. Acceptance for 1.0

- Every requirement above has at least one automated test or check in CI that names its ID, or accessibility.md says why it cannot be tested.
- No accessibility or usability requirement is open without a reason in accessibility.md.
- A new user with EMS-ESP gets from installation to a rating using only the README.
- Feedback from at least three installations with different boilers.
