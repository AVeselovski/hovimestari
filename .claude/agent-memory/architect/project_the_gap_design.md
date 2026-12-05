---
name: The gap design (step 7)
description: Why the gap's rule is quarters of the open need, then recency either way, then calories; plan_entries with a CHECK migration; fill opener in the section heading; review round 1 lessons
type: project
---

`docs/design/the-gap.md` (2026-12-05, before design review). The rule: fits under the kcal upper bound; band = quarters of the open need covered (protein to floor while open, else kcal to lower); then recency as days to the nearest use either way within 56 days (never used first); then the kcal band; then name, id. Fill = greedy top-of-list per day, max 6 items, each once per day; "Different proposal" counts everything shown as used on its day.

**Why:** measured on an invented 18-item library (Python replica in the session scratchpad, not kept): kcal band before recency proposed the same pair on 5 of 5 weekdays; recency first gave 5 different pairs, all closing. Hard-excluding shown items left 7 of 7 days open on the second press; counting them as used kept 7 of 7 closed. A continuous score never ties, so the FR-GAP-06 tie-break would never act. Artur's real library was not readable, so these are claims on invented data: re-measure if he reports a dull list.

Review round 1 (orchestrator, 2026-12-05) reversed three calls: the assistant batch write `plan_entries` ships in slice (c) with action `entries.planned` and a DROP/ADD of the `assistant_changes_action` CHECK (as 0009 and 0011 did); "Fill days" sits in the Day tab section's heading row, covering the shown day and six after; no hand-built scroll correction after an add, the section is disarmed until the new list settles instead.

**Why:** I had claimed the CHECK change risked the DB-ownership issue; a CHECK creates no owned object, and a refused ALTER only fails Fly's release_command while the old version serves. Per-item log calls cannot fit 84 items in 30 writes a minute. The Day-tab opener rejection rested on a false premise (the section shows on every fillable day).

Gotchas the review caught: `days.ts` importing `gap.ts` that uses `DayReadingSchema` at top level is an ESM TDZ cycle (split `dayGap.ts`); `changeText`'s `never` default returns the action string at runtime and `spokenText` throws, so any new record action needs a web guard deployed first; a figure from `withPlan` must be labelled Planned and never restate the summary in other words; a response the device recomputes from must carry its own base reading and targets, not rely on a cache; a filter checkbox whose visibility depends on a count the filter zeroes disappears once ticked; check file length limits (FoodSheet at 495 of 500).

**How to apply:** a later change to the gap ranks through `rankCandidates` in `packages/types/src/gap.ts`; re-run a replica before claiming what a rule change does. A new record action is a CHECK migration plus a `changeText` case. Before calling something a forced workaround, verify the premise against the design's own state table.
