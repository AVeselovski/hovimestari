<!-- Design review round 2 of the-gap.md (2026-12-05), kept verbatim. Its findings bind the slices: A1, A2 in slice (a); N1, N3, N4, N7 in (b); N2, N5, N6 in (c) and (d). -->

# Design review, round 2: `docs/design/the-gap.md` at 7ee1a8d

**Verdict: approve.** No critical or blocking findings remain. Slice (a) can go to the backend engineer now. Two of its edits come straight from this report (A1 and A2), and neither needs another architect round. One major finding remains, on the disarm in slice (b). It is fixed in the slice (b) brief and does not touch slice (a). Every other finding is minor or a nit, and an engineer can take each one as written.

## 1. Round 1 findings: answered?

| Finding               | Answered    | Note                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1 import cycle       | Yes         | `dayGap.ts` has a type-only `DayReading` import. `gap.ts` imports `days.ts` one way only. A load-order test is in slice (a).                                                                                                                                                                                                               |
| M2 Planned label      | Yes         | The line shows only the room to the upper bound, labelled Planned. The fill rows are labelled too. The distances reuse the summary's keys. One new issue, see N3.                                                                                                                                                                          |
| M3 checkbox           | Yes         | `overCount` is independent of `includeOver`. The checkbox shows while `overCount > 0` or ticked. The limits are separate. The over-row order is total. The fitting rows are kept while the over rows load.                                                                                                                                 |
| M4 `FillDay` inputs   | Yes         | `before` and `targets` were added. `fillOutcome(before, targets, items)` is tested equal to `after`.                                                                                                                                                                                                                                       |
| M5 batch tool         | Yes, mostly | Migration 0013, the record shape, the brake arithmetic, the web guard in slice (a), and the role check are all correct. The replay answer shape is unspecified (N5). The rollback plan deletes record rows (N6).                                                                                                                           |
| M6 scroll correction  | Dropped     | The disarm replacing it is under-specified (N1, major).                                                                                                                                                                                                                                                                                    |
| M7 `FoodSheet` split  | Yes         | `useFoodSheetStack.ts`.                                                                                                                                                                                                                                                                                                                    |
| M8 opener             | Yes         | The opener is in the section heading row. The rationale is now true: the section shows on every today-or-later day with targets.                                                                                                                                                                                                           |
| m1 rule               | Yes         | Step 5 says higher first. `exclude` is defined. The fill skips items that cover nothing open. The rule is fully determined. Checked: protein open with calories within the range, protein closed with calories under the lower bound, a day already past the upper bound with nothing fitting, over rows, and equal names (decided by id). |
| m2 FR-GAP-07 test     | Yes         | The test uses an estimate and a food that is not a favourite.                                                                                                                                                                                                                                                                              |
| m3 fixture assertions | Yes         | They are labelled as fixture assertions, and the fixture is committed.                                                                                                                                                                                                                                                                     |
| m4 FR-GAP-02 wording  | Yes         |                                                                                                                                                                                                                                                                                                                                            |
| m5 "close" on screen  | Yes         | One line still claims something false (N2).                                                                                                                                                                                                                                                                                                |
| m6 a failed **+**     | Yes         | It shows in the toast, as other failed entry writes do (`useEntryActions` toasts). `onGone` is named.                                                                                                                                                                                                                                      |
| m7 stacked swap sheet | Yes         |                                                                                                                                                                                                                                                                                                                                            |
| m8 slice file lists   | Yes         |                                                                                                                                                                                                                                                                                                                                            |
| m9 read ahead         | Yes         |                                                                                                                                                                                                                                                                                                                                            |

## 2. Findings in this round

### Major

**N1. The disarm is specified against a hook that cannot do it.** Section (f), "Presses during the change". Slice (b). An engineer can take this as written.

`useArmedAtRest(open, enabled)` is built for a sheet:

- It disarms when `open` turns true.
- It arms only after the sheet calls `onOpened` and `ARM_DELAY_MS` has passed.
- Callers pass `enabled = useIsMobile()`.

The doc says it runs "keyed by the day's planned reading" until the list "has rendered and settled", but the hook has no key and no signal for "settled". Three cases are also left open:

1. **A failed add, or a replay that changes nothing.** The planned reading never changes, so the section is never re-armed as written.
2. **Stale figures.** The section stays disarmed between the day's answer, which changes the reading, and the list's answer. During that time the old rows show "Planned becomes" figures computed against the old reading. Those are wrong figures on screen. The doc also says the disarm does not change their look.
3. **No feedback.** Presses do nothing and nothing looks different. On a slow connection the disarm lasts for the add request plus the list read, and the person keeps tapping.

Specify it as follows:

- **A small hook, `useArmedAfterChange(key)`,** built on `useHeldPresses`, the press rule `useArmedAtRest` uses. It returns the same `guardProps`.
  - It disarms on a **+** press, and whenever `key` changes. The key is the planned reading plus the list's `dataUpdatedAt`.
  - It arms `ARM_DELAY_MS` after the rows for the current key have rendered.
  - It arms at once when the add ends without changing the reading: a failure, an unconfirmed add, or a replay.
  - It works at every width. Rows that reorder under a mouse matter on desktop too, and the delay is short.
- **While the reading on screen is newer than the list's,** hide each row's "Planned becomes" line. Keep the line's height, so nothing moves. Do not show the stale figure.
- **The pressed **+** shows busy,** through `useLogAgain`'s `busyKey`, which already exists.
- **Tests.** Add an add-fails case (the section re-arms) and a check that no stale "Planned becomes" figure is shown between the two answers.

### Minor

**N2. The "cannot" line states something the app does not know.** Copy key `day.fill.notReached`. An engineer can take this.

"Your library cannot bring this day's plan to the floor and the range" is a claim about the whole library. The rule is greedy, and the doc's own rejected-alternatives table says an exhaustive search "would find closures the greedy fill misses". The line should state what is true:

> "This proposal does not bring the day's plan to the floor and the range. It is as near as the app's rule gets."

The feature doc already says "the nearest the rule reaches". FR-GAP-11 says "cannot close". The copy states the weaker fact the app can stand behind.

**N3. "at the floor and range" is wrong for a day past the range.** Copy key `day.fill.atFloorAndRange`. An engineer can take this.

`closed` also holds when Planned is above the upper bound. Use "Planned: at or past the floor and the lower bound". This mirrors `day.gap.closed`.

**N4. The empty Planned line keeps its room.** Section (f), the Planned line and "What holds between states". An engineer can take this.

The line is empty in every position but one, and it "keeps its room". That is the reserved empty space the owner rejected (`mobile-ui-lessons.md`, lesson 17). It buys nothing here:

- The section is the last thing on the tab.
- The line only appears or goes when the planned reading changes, and then the rows are replaced and disarmed anyway (N1).

Render the line only when it has a figure.

**N5. `plan_entries`' answer and its replay are unspecified, and the named replay has the wrong shape.** Section (d), Assistant tools. Slice (c). An engineer can take this.

`replayEntryBatch` answers `{ ids, days }`. Its sibling `replayCopies` answers `{ entries, days }`, but for a single `toDate` only. Specify:

- `plan_entries` answers `{ entries, days }`, as `copy_entries` does.
- Its replay is a new `replayPlans`. It returns the entries still present, through `getEntry`, in record order, and `days` for the distinct dates of the record's lines.
- The MCP test asserts that a replay answers in the same shape as the first call.

**N6. The rollback plan deletes the person's record.** Section (c), "Rollback". An engineer can take this.

"Deleting any rows that hold it" erases changes the assistant really made, which FR-AI-10 keeps. A value left in a CHECK that no code writes is harmless. Make the rollback code-only and leave the constraint as it is.

**N7. Midnight leaves the list stale.** Section (f), "Data". Slice (b). An engineer can take this.

`afterDayChange` re-reads days and targets. At midnight, yesterday's list should disappear, because a past day has no gap, and the recency of every item shifts by a day. Add `["suggestions"]` to `afterDayChange`, with a test.

### Nit

- **Slice (a), app rules.** The new section's text names `propose_fill`, which does not exist until slice (c). Ship slice (a)'s section without that sentence, and add it in (c). An engineer can take this.
- **Slice (a), "Web fixtures that the new gap field breaks".** The fixtures are fewer than the risk suggests. The web fake (`components/day/__tests__/support.ts`, `fakeDays.ts`) and `lib/api/__tests__/days.test.ts` / `invalidation.ranges.test.ts` already build days through `summarizeDay` and `daySummaryOf`, so they get `gap` for free. The backend `days.db.test.ts` uses `toMatchObject`. The engineer should run `pnpm typecheck` and `pnpm test` and fix only what fails. Expect `packages/types/src/__tests__/summarizeDay.test.ts` if it uses whole-object `toEqual`.
- **The rule line** says "in order of how much … each one covers" but does not mention recency, which also orders the rows. It is fine as a one-line summary. The feature doc carries the full rule.

## 3. Slice (a): ready to hand over?

Yes. Hand it over with the two edits below, which the engineer can take straight from this report.

- **Files.** Complete: the types (`dayGap.ts`, `gap.ts`, `days.ts`, the `recipeFilter.ts` comparator, `index.ts`), the service, the route, the tool, the registry, the tool descriptions, the app rules, the smoke check, `changeText.ts` and the fixtures.
- **Tests.** Complete, and they pin what matters: the worked example, the tenths edges, null gaps, the load order, the bands, the over rows, FR-GAP-07, recency, a total order, the DB scoping and windowing, and the `changeText` guard. The guard test is specified to fail on today's code. Check: `changeText` today returns the action string, and `spokenText` throws on it (`ConnectionActivitySheet.tsx:267`).
- **Docs.** Complete: `the-gap.md`, `days.md`, `connected-ai.md`, `settings.md`, `features.md`, the link map and the app rules stamps.

**A1. The food item needs its grams now (a slice (a) API change that slice (b) would otherwise force).**

The Day tab row writes the amount the way an entry row does, for example "1 × Tub · 200 g". The candidate weighs a portion "at its grams now", but `FavouriteFood.lastAmount.grams` is the grams of the last entry, and `LastAmount` carries no current portion grams. The row label would then disagree with its own `figures` whenever a portion was edited since.

Add to the food member of `GapItemSchema` the amount as the add will store it:

```ts
amount: z.object({ grams: z.number(), portion: z.object({ id, unit, name, count }).nullable() });
```

`candidatesOf` resolves it from the `food_portions` read it already makes. Adding this now keeps slice (b) from reshaping slice (a)'s answer after it has shipped.

**A2.** Leave the `propose_fill` sentence out of slice (a)'s app rules section. See the first nit.

## 4. Would slices (b) to (d) force a change to slice (a)'s API?

Only A1. I checked each of these against slice (a)'s answer:

- The section needs the Planned line from `day.gap`. It is there.
- Over rows use `fits`. It is there.
- The fill days view needs each day's gap and `closed` from the range. `gap` is on every `DaySummary`.
- **+** builds its body from `add`. It is there.
- `FoodSheet`'s `start` takes a `GapItem`. It is there.
- The read ahead needs no new field.
- The swap and fill answers are slice (c)'s own shapes.

Nothing else is missing.
