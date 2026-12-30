# 3. Counters count, the history shows

**Status:** accepted, 2026-12-30

**Context.** The number of starts can come from the counter of the boiler or from counting the changes of the burner in the history. Counting misses burns that begin and end between two messages, and ends after about 10 days. The counter misses nothing and reaches back for years, but does not say when exactly a burn was or how long it lasted.

With one boiler, both had the same number of starts on six of seven days. On the seventh, the history lacked about one start in six ([details](../architecture.md#two-kinds-of-data)). Such days matter most here, because very short burns are the problem that the card looks for.

**Decision.** All numbers of starts and burner minutes come from the counters. Single burns, pauses and cycling phases come from the history. No number mixes both. If they differ, the card says by how much (NUM-8).

**Consequences.** Totals are right even for days with many tiny burns. The rating uses the average minutes per start, because the counters allow nothing else, and the median appears only where there is history. Boilers without a counter still work, with a clear limit (SRC-5).
