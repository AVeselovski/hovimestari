# Design: untracked days

Status: draft, for design review
Branch: `feat/untracked-days`
Requested by: Artur, 2026-12-27: "We need a possibility to mark days "untracked/uncounted", so it's values are not affecting weekly average and connected assistant can tell that too, not assuming that a day left untracked with one or 2 entries won't look like a very low cal day."

**The problem, without the mechanism.** On a busy day a person logs a coffee and lunch and nothing more. The app cannot know that, so the day counts whole in the week's average, and an assistant reads it as a very low day. The person needs to say "this day is not fully logged", and every reader of the day has to hear it.

**The word** is **untracked**, on screen, in the API (`untracked: boolean`) and to the assistant.

**The rule**, stated once: an untracked day keeps its entries and its true sums, and the app measures them against nothing and counts them in no average. It holds the same way on a past day, today and a later day.

## 0. Product decisions the owner may want to shelve

| #   | Fork                                                                         | Recommendation, and why                                                                                                                                                                                                                                   | If the other way                                                                                                          |
| --- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 0.1 | The word: "Untracked" or "Uncounted"                                         | **Untracked.** It states what the person did. "Uncounted" collides with "not counted", which recipe lines such as salt already carry, and with the days an average counts                                                                                 | Copy, one field name, one tool name. After release the field name costs a compatibility step, so veto the word early      |
| 0.2 | What an untracked day still shows against the targets                        | **Nothing.** The sums stay. Range, gauge, distances, gap, "From your library" and Fill days stand down. A distance from half a day's figures is the wrong reading he describes, in another place                                                          | Keep them all: drop the `untracked` branch from `summarizeDay`, `MacroBlock` and `WeekRow`. The average rule stands alone |
| 0.3 | Whether the rule differs for today and later days                            | **No.** One rule, so midnight changes nothing on the day. Marking today is saying "I stop tracking today"                                                                                                                                                 | One condition on `relation` in `summarizeDay`, plus a second wording in the docs and the app rules                        |
| 0.4 | Whether an untracked day counts in the Planned average                       | **No**, in neither reading. A half-planned day pulls Planned down the same way                                                                                                                                                                            | One filter in `averageOfDays`                                                                                             |
| 0.5 | Where it is marked                                                           | **A checkbox on the Day tab, under the log and apart from it.** One place, on every date, empty days included. Section f says why not the header, the Entries row or the summary                                                                          | Any other place is a move of one component                                                                                |
| 0.6 | Marking several days from the week sheet                                     | **No**, by Artur's word of 2026-12-28. The week sheet shows the mark. Its rows are whole-row buttons that open the day, so marking there needs an edit mode. Several days in a row are the date arrows and one tap each, or one sentence to the assistant | A slice of its own. The API already takes several dates                                                                   |
| 0.7 | Whether the app suggests marking a sparse day                                | **Never.** That would be the app judging a day                                                                                                                                                                                                            | None planned                                                                                                              |
| 0.8 | File separately: "No entries" across the average row means "nothing counted" | **Fixed where this change makes it false** (untracked days that hold entries): the row says "No days counted". The other cases stay as `TODO.md` describes them                                                                                           | Drop the new line, and the row says "No entries" over days that have some                                                 |

## 1. Requirements validation

**Verdict: aligned, with additions.** No requirement forbids it, and it serves the overview's promise that figures are the person's own. NFR-ADV-01 (no advice) holds: the mark is the person's statement and the app never makes or prompts it. NFR-AI-02 and NFR-AI-03 hold: the assistant calls the same services, and its tool ships in the same change.

Wordings, approved by Artur on 2026-12-28. They stand in `docs/requirements.md`, except the sentence on FR-DAY-16, which waits in `TODO.md` with the rest of that wording.

- **FR-DAY-17**, new: "The system shall let a user mark any day as untracked, and take the mark off again. An untracked day keeps its entries and shows both totals, with no position against the targets and no gap, and counts in no average. The system shall never mark a day as untracked by itself, nor suggest it."
- **FR-DAY-04**, one sentence added to the wording that waits in `TODO.md`: "An untracked day shows both totals with no position."
- **FR-DAY-08**, one sentence added to the waiting wording: "It shall show which days are untracked."
- **FR-DAY-16**, one sentence added to the waiting wording: "An untracked day counts in neither reading."
- **FR-GAP-01**, one sentence added to the waiting wording: "An untracked day has no gap."
- **FR-GAP-08**, one sentence added: "An untracked day cannot be selected."
- **FR-AI-06**, "days with their totals" becomes "days with their totals and whether they are untracked".
- **FR-AI-07**, appended to the waiting wording: ", and mark days as untracked and take the mark off".

## a) Overview

A new table holds one row per user and date. Every day the API answers carries `untracked`. The shared `summarizeDay` and `averageOfDays` apply the rule, so the server, the web's cache patch, the web's test fakes and the assistant cannot disagree. One route and one assistant tool set and clear the mark for one or several dates.

## b) Components and responsibilities

| Where                                                                                       | Change                                                                                       |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `packages/types/src/days.ts`                                                                | `untracked` on the summary, the rule in `summarizeDay` and `averageOfDays`, the write's body |
| `packages/types/src/results.ts`                                                             | The write's answer                                                                           |
| `packages/types/src/gapFill.ts`                                                             | An untracked day in a proposal: marked as such, no items                                     |
| `packages/types/src/assistantChanges.ts`                                                    | One action, one summary form                                                                 |
| `db/schema/untrackedDays.ts` (new), migrations 0021 and 0022                                | The table, the record's CHECK, the owner hand-over                                           |
| `services/reads/days.ts`                                                                    | Reads the marks beside the entries, for one day and for a range                              |
| `services/reads/gap.ts`                                                                     | Fill and swap on an untracked day                                                            |
| `services/writes/untrackedDays.ts`, `services/writes/recorded/untrackedDays.ts` (new)       | `setDaysUntracked`, and the recorded form with its replay                                    |
| `routes/days.ts`                                                                            | `PUT /days/untracked`                                                                        |
| `mcp/tools/writes/days.ts` (new), `mcp/appRules.ts`, four read tool descriptions            | `set_days_untracked`, and the rules                                                          |
| `components/day/UntrackedDay.tsx` (new)                                                     | The checkbox                                                                                 |
| `DaySummary.tsx`, `WeekTable.tsx`, `WeekAverageRow.tsx`, `FillDays.tsx`, `FillProposal.tsx` | How an untracked day reads                                                                   |
| `hooks/useUntrackedAction.ts` (new), `lib/api/days.ts`, `lib/invalidation.ts`               | The write, its failure line, the cache                                                       |
| `settings/_components/changeText.ts`                                                        | The Activity line                                                                            |

## c) Data model

```ts
// apps/backend/src/db/schema/untrackedDays.ts, exported from schema/index.ts
/** The days a user marked untracked. A row is the mark. No row, not marked. */
export const untrackedDays = pgTable(
  "untracked_days",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** A calendar date, as an entry's. */
    date: date("date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.date] })],
);
```

- **Time zones.** The date is a plain calendar date, as `entries.date` is. A time-zone change moves "today", never a mark.
- **Account deletion.** The cascade takes the rows.
- **Migration 0021** comes from `db:generate` and holds the table and the `assistant_changes_action` CHECK with `'days.untracked_set'` at its end. By hand, the key to `users` moves above the CHECK's DROP: the server's writes lock `users` first and `assistant_changes` after, and it still answers while the migration runs.
- **Migration 0022** is custom, `0022_untracked_days_owner.sql`: `ALTER TABLE untracked_days OWNER TO schema_admin;` inside the same guarded `DO` block as `0014_grocery_owner.sql`. It has to be the migration right after 0021, and `migrations.test.ts` gets the same check for it as for 0013 and 0014. The live role is settled (`build-progress.md`), so nothing waits for the owner.
- **Lists that name tables:** `SEEDED_TABLES` and one row in `seedOneOfEach.ts`, `MOVED` in `afterRestore.db.test.ts`, one line `account: untracked days` in `scripts/go-live/counts.sql` with the lines after it renumbered, and "32" becomes "33" in both places of `docs/setup/move-your-data.md`. `after-restore.sql` finds tables by `user_id` and needs no edit.

## d) API interface

### Slice 0: the shared shapes

```ts
// days.ts
export const DaySummarySchema = z.object({
  date: IsoDateSchema,
  today: IsoDateSchema,
  relation: z.enum(["past", "today", "future"]),
  /** The person marked the day as not fully logged. Its readings then have no positions, its gap is null and no average counts it. */
  untracked: z.boolean(),
  // targets, eaten, withPlan, entryCount, plannedCount, unmarkedCount, gap: as today
});

/** How many dates one write marks at most. */
export const MAX_UNTRACKED_DATES = MAX_DAY_RANGE; // 42

/** `PUT /days/untracked`. A date given twice counts once. */
export const DaysUntrackedBodySchema = z.strictObject({
  dates: z.array(IsoDateSchema).min(1).max(MAX_UNTRACKED_DATES),
  untracked: z.boolean(),
});
export type DaysUntrackedBody = z.infer<typeof DaysUntrackedBodySchema>;

export function summarizeDay(
  date: string,
  today: string,
  rows: readonly DayRow[],
  targets: TargetRanges | null,
  untracked?: boolean, // false when left out
): DaySummary;

// results.ts
/** What `PUT /days/untracked` answers: the dates whose mark changed, and every date asked for, both in date order. */
export const DaysUntrackedResultSchema = z.object({ changedDates: z.array(IsoDateSchema), days: z.array(DaySchema) });
export type DaysUntrackedResult = z.infer<typeof DaysUntrackedResultSchema>;

// gapFill.ts, on FillDaySchema
/** The day is marked untracked, so it gets no items and no gap. False, from a server without it. */
untracked: z.boolean().default(false),
// gapFill.ts, on FillStart
untracked?: boolean;

// assistantChanges.ts
// ASSISTANT_CHANGE_ACTIONS gains, last: "days.untracked_set"
// AssistantChangeSummarySchema gains: the dates whose mark changed, and what it was set to
z.object({ entity: z.literal("days"), untracked: z.boolean(), dates: z.array(IsoDateSchema).min(1) }),
```

- **`summarizeDay` with `untracked` true:** `energy` and `protein` are null in both readings and `gap` is null. `targets`, the figures, `includesEstimate` and the three counts are what they are without the mark.
- **`averageOfDays`:** both filters gain `!d.untracked`. It tests truthiness, so a day from a server without the field counts as before. Never write `=== false`.
- **`proposeFill`:** a start with `untracked` true gives `items: []`, `gap: null`, `afterGap: null`, `closes: false`, `after` equal to `before`, `targets` as given.

### Endpoints

| Method and path                      | Auth   | Change                                                                                                        |
| ------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/days?from=&to=`         | Bearer | Each day carries `untracked`. The average leaves untracked days out                                           |
| `GET /api/v1/days/:date`             | Bearer | Carries `untracked`                                                                                           |
| `GET /api/v1/days/:date/suggestions` | Bearer | No code change: `gap` is null, so the list is empty                                                           |
| `POST /api/v1/fills/propose`         | Bearer | An untracked day answers `untracked: true` and no items                                                       |
| `POST /api/v1/fills/alternatives`    | Bearer | An untracked day answers no alternatives, as a day without targets does. The check becomes `day.gap === null` |
| `PUT /api/v1/days/untracked`         | Bearer | New                                                                                                           |

```
PUT /api/v1/days/untracked
{ "dates": ["2026-12-24", "2026-12-25"], "untracked": true }

200 { "changedDates": ["2026-12-25"], "days": [ Day, Day ] }
400 invalid_date       a date that is not a calendar date
400 invalid_request    no dates, more than 42, an unknown field, untracked missing
401                    as every route
404 user_not_found     the account is gone
```

The same mark again changes nothing and answers 200 with `changedDates: []`. Every write that already answers `days` carries the field with no change of its own, because each reads through `getDays`.

### One deploy apart

- **Old web, new server.** Extra fields are ignored. A day already marked shows its right sums and a filled gauge, and the distance slots say "Nothing marked eaten" or "No entries" because the positions are null. "From your library" goes. The server's average is right, and the old build's own cache patch can count the day until the next read. Only a person who has marked a day on an updated device sees this, until the old app reloads.
- **New web, old server.** `untracked` is missing and reads as not marked. A press on the row answers 404 and the usual failure line. The deploy order (server first) makes this window short.

## e) Data flow

1. The person ticks **Untracked day** on 25 December. The box shows its new state at once and the row refuses a second press until the answer.
2. `PUT /days/untracked` with that one date.
3. The service, in one transaction: the user's row `FOR NO KEY UPDATE`, then `INSERT … ON CONFLICT DO NOTHING RETURNING date`, or `DELETE … RETURNING date`. The returned dates are `changedDates`.
4. After the commit, `getDays` reads every date asked for.
5. The web puts the day in the cache, patches every cached week and works out its average again with `averageOfDays`. Then it invalidates the weeks: an open week sheet reads once behind its patched figures.
6. Nothing else is said. The box and the summary show the mark, and a press on the box takes it back.

**Locks.** `NO KEY UPDATE` on the user makes two marks run one after the other, on the screen and through an assistant. Entry writes take `KEY SHARE`, which it does not block. An entry write and a mark on one date touch different rows, so neither can undo the other.

**Failure.** The box goes back to the stored state and the toast has the usual line, with Try again where the request may have landed. The next mark of the same day that lands closes it. A mark of another day leaves it, because nothing else says the first was not confirmed. A retry is safe, since the write states the end state.

## f) Frontend architecture

### Marking: `UntrackedDay`

**Changed 2026-12-28, after the owner used it.** It shipped as `UntrackedRow`, a full-width row in the entries' own form with the whole row as its target, and it read as a log item: it washed under the pointer and flipped from a press on its words. It is now `UntrackedDay`, a setting under the log, and only the box flips it.

It mounts once, in `DayTab`'s entries column, in one block with `EntryList` (`gap-6`), 32px over `GapSection`, whenever `day !== null`:

```tsx
<div data-untracked-day="" className="flex items-start gap-3 text-sm">
  <label className={`${touchHitArea} flex shrink-0 cursor-pointer`}>
    <Checkbox checked={…} onChange={…} aria-labelledby={nameId} aria-describedby={hintId} className="flex" />
  </label>
  <div className="min-w-0">
    <p id={nameId} className="font-semibold text-ink">Untracked day</p>
    <p id={hintId} className="text-ink-muted">Kept out of the week's average.</p>
  </div>
</div>
```

- **Nothing of an entry's form.** The box is on the column's text edge, not under the marks. The words are 14px with a semibold name, not the entries' 16px. No rules, no wash. 24px over it and 32px under it tie it to the log without joining it.
- **Weighed in the browser and left out:** the name at 16px (still an entry's type), and the words at the start with the box at the column's end, a settings row. At 1280 that put the box 470px from words that do not press it, and on a phone in the column of the entries' figures.
- **Only the box is the target**, 44 by 44px, ending where the words start.
- **The words are the box's name and description, and stay plain text a screen reader can reach.** Hidden, they were heard once each, but a finger exploring the screen with VoiceOver found nothing on about 200 px of visible words.
- **It reads as a setting, not a warning:** ink label, muted hint, the accent only on a ticked box. The label and hint are the same in both states, so nothing resizes.
- **Why here.** The header is full at 320 (launcher and Week). The Entries row has no room beside Mark all eaten and Copy, and those hide on an empty day. A row in the summary would push the entries down on every day, for a rare act. Under "From your library" it would jump when that section leaves. An untracked day holds few entries, so the box sits in thumb reach.
- **While sending** it is not dimmed and not `disabled`, so focus stays: a second press is ignored. While `actions.holding` a press does nothing, as with the marks.
- **From the keyboard**, focus stays on the box through the press and the answer.
- **A mark that lands shows no toast.** On a phone with a home indicator the toast lies over the control it confirms, and over the next day's, so marking a holiday week with the date arrows failed: the tap landed on the toast. The box is in place, shows its state and is its own undo, and a screen reader hears its change. A failure still shows its toast, and `toast.show` answers a function that closes that one, which the next mark of the same day that lands calls.
- **The page holds its place.** Marking takes "From your library" away, which can be most of the page, and a page scrolled down would be pulled back under the thumb. `DayTab` runs `useScrollHold` on `<main>` from the press until another day is shown, measuring the entries' column, with a blank reserve at the column's end. Coming back to the day holds nothing until the next press.

### Reading: the Day tab's summary

On an untracked day each macro's block states the word once, where the measure was:

- The heading line's `<p>` says **Untracked** in place of the range, in the range's own type and in ink, `data-untracked=""`. Muted at that size it was too faint. The same place serves a day without targets, whose `<p>` is empty today and keeps its room. It is not `aria-hidden` then.
- The gauge is `GaugeFrame`, the empty track of the same height. On a day without targets there is none, as today.
- Both distance slots are empty and keep their room. "No entries" and "Nothing marked eaten" do not show: the `unrecorded` rule gains `!day.untracked`.
- The figures, "≈", carbs, fat, the estimate line and the line for entries not marked eaten stay as they are. So do Mark all eaten, Copy and every way to add an entry.
- Set targets and "Targets start …" stay on a day without targets.

"From your library" goes because `gap` is null. No code hides it.

### Reading: the week sheet

- An untracked day keeps its figures in ink. Its gauge row holds one cell in place of the two, saying "Untracked": `colSpan={4 + EDGE_SPAN}`, `data-week-untracked=""`, the classes `GAUGE_CELL`, `EDGE_CELL` and `text-xs leading-4 text-ink-muted`. 2px and 16px make the row's 18px on a phone, and it fits in the 20px from `md`. The text stays `text-xs` from `md`, because 20px of line height would grow the row.
- An untracked day with no entries says "No entries" above and "Untracked" under it.
- The gauge row is `aria-hidden`, so the date header gains an sr-only "Untracked" beside the unmarked line.
- `WeekAverageRow` gains `uncounted: boolean`: a day of the week is untracked and holds entries. When Planned counts no day, the row says **No days counted** with `uncounted`, and **No entries** without it.
- The counted line under the title needs no change. It already says how many days each average counts.

### Fill days

`fillable` is false on an untracked day, since its gap is null. Its detail line says **Untracked**, tested before "No targets" and "Planned: at the floor and range". `FillProposal` gives an untracked day no distances and the note "Untracked", for a day marked on another device while the sheet is open.

### Copy: every new string

| Key                                  | Text                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `day.untracked.label`                | Untracked day                                                                                       |
| `day.untracked.hint`                 | Kept out of the week's average.                                                                     |
| `day.reading.untracked`              | Untracked                                                                                           |
| `day.week.average.noneCounted`       | No days counted                                                                                     |
| `settings…headline.daysUntracked`    | {count, plural, one {Marked # day untracked} other {Marked # days untracked}}                       |
| `settings…headline.daysUntrackedOff` | {count, plural, one {Took the untracked mark off # day} other {Took the untracked mark off # days}} |

The Activity line lists the dates under its headline. No new token: everything uses `ink`, `ink-muted` and the checkbox's accent. `Untracked` is one key, used in five places.

### State and cache

`useUntrackedAction` composes into `useEntryActions` as `useFillActions` does, with the same dependencies. It adds to `EntryActions`:

```ts
/** Marks `date` untracked or takes the mark off. */
setUntracked: (date: string, untracked: boolean) => void;
/** The state each date is being set to, while its answer is out. The row shows it over the cached day's. */
settingUntracked: ReadonlyMap<string, boolean>;
```

`lib/invalidation.ts` gains:

```ts
export async function afterDaysMarked(client: QueryClient, days: readonly Day[], sentInZone: number): Promise<void>;
```

- It cancels each day's read, sets the day, calls `putDaysInRanges`, and marks `["suggestions", date]` stale for those dates. Nothing else depends on the mark, so the log, foods, meals, recipes and groceries are not read again. Taking the mark off today or a later day reads that day's suggestions once.
- Then it invalidates the week ranges with the default refetch, as `afterEntryWrite` does. `putDaysInRanges` cancels a range's read and clears its stale flag, and knows only the answered days. Without the invalidation a week on its first read stayed on its loading frame, a week out of date for another day counted as fresh, and a mark that crossed midnight or overlapped an entry write left the week's row old. An open week sheet reads once behind its patched figures. With the sheet closed nothing observes a range, so marking makes no read at all.
- An answer from before a time-zone change is not cached. Its days and ranges are read again.
- The write runs inside `counted([date])`, so an entry write out on the same date ends in one read of that day.

**Offline.** Nothing is sent or queued. The box stays as it was and the toast says "You are offline. Changes need a connection.", as every one-tap mark does. A cached untracked day reads as untracked offline.

### What must hold between states

1. Ticking and unticking moves nothing in or above the control: its own top, the summary's height and every entry's top are equal to the pixel, on past, today and future, with targets and without, at 320, 390 and 1280.
2. Only what is under it comes and goes, and the page does not scroll.
3. The box never flickers back: pressed, sending and stored show the same state.
4. A week row's height and every column's x are the same tracked and untracked, and the average row's top does not move.
5. The press that takes the mark off puts back exactly the day, week and average that were there before.
6. A day marked untracked before midnight reads the same after it.

## Connected assistant

### The tool

`set_days_untracked`, the 37th write tool. Input: `requestKey`, `dates` (1 to 42 of a date or `today`), `untracked`. Destructive, as the other on and off tools are, because false takes marks off. It calls the route's schema and service through `recordedWrite` with the user lock `no key update`.

Description: "Mark one or several days as untracked, or take the mark off with untracked false. The person says a day is untracked when they did not log everything on it. It keeps its entries and figures, has no positions and no gap, and counts in no average. Answers the dates that changed and the days as they are now."

- **Answer:** `{ changedDates, days }`, the days without their entries, as `get_days` reads them.
- **Record:** action `days.untracked_set`, `entityIds: [user.id]` (the column needs a uuid and the row has none), summary with the changed dates. Nothing changed records nothing and answers `unchanged`.
- **Replay:** `changedDates` from the record, and those days as they are now.
- **Request key:** `"dates"` joins `ID_SETS` in `requestHashOf`, so a retry with the dates in another order is the same call. No other write tool takes `dates`. `today` counts as written.

Read tools need no code. `get_day` and `get_days` pass the day through, so `untracked` sits beside the figures. `get_context` answers no day, only the rules. Descriptions gain one sentence each: `get_day` and `get_days` "untracked true means the person marked the day as not fully logged, so its figures are not all they ate: no positions, no gap, in no average."; `get_suggestions` "An untracked day gets none."; `propose_fill` "An untracked day gets none and is not open."

### The rule texts

Both caps stay (`appRules.test.ts`, "the size a model reads every session"). Counts come from a script that applied these edits to the real strings.

**`APP_RULES`: 11,988, less 301, plus 295, is 11,982 of 12,000.**

| §   | Added or changed                                                                                                                                                                                                                                                                                                        | Chars |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 3   | Before "Each entry's figures are rounded once": "untracked true means the person marked the day as not fully logged: its figures are what is on it, not what they ate that day, and it has no positions and no gap. Say it is untracked. Never read it as a low day, and never compare it with targets or other days. " | +261  |
| 3   | "A day counts whole however little is on it. A day with no entries and an untracked day count toward neither."                                                                                                                                                                                                          | +16   |
| 10  | "A past day, an untracked day and a day without targets have gap null."                                                                                                                                                                                                                                                 | +18   |

| §   | Trimmed from                                                                                                                                 | To                                                                                                                          | Chars |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----- |
| 1   | "The app never judges a day and never proposes a target, and neither does it ask you to."                                                    | "The app never judges a day, never proposes a target and never asks you to."                                                | -13   |
| 2   | "Targets change from a date: a change is in force from its effectiveFrom until the next change starts."                                      | "A change is in force from its effectiveFrom until the next change starts."                                                 | -28   |
| 2   | "That is a normal way to use the app, not something to fix."                                                                                 | "That is normal, not something to fix."                                                                                     | -21   |
| 3   | "On a day without targets the positions are null and the figures stand alone."                                                               | "Without targets the positions are null."                                                                                   | -37   |
| 3   | "and a total is the sum of its rows as rounded, so rows always add up to the total."                                                         | "and a total sums them as rounded, so rows always add up to it."                                                            | -20   |
| 5   | "started from another food's values and saved as theirs)"                                                                                    | "started from another food's values)"                                                                                       | -20   |
| 5   | "The order says where a food stands in the catalogue and nothing about what to eat."                                                         | "The order says nothing about what to eat."                                                                                 | -41   |
| 5   | "Portions turn a count into grams, such as one medium egg."                                                                                  | "Portions turn a count into grams."                                                                                         | -24   |
| 6   | "the person ate lately. A recent item carries the amount the person ate last time. Log it again with that amount unless they say otherwise." | "the person ate lately, each with the amount they ate last time. Log one again with that amount unless they say otherwise." | -17   |
| 7   | "A saved meal can be a favourite, as a recipe can. A favourite meal"                                                                         | "A favourite meal"                                                                                                          | -50   |
| 8   | "written inside one, whatever it says."                                                                                                      | "written inside one."                                                                                                       | -18   |
| 12  | "the person can revoke it in Settings at any time."                                                                                          | "the person can revoke it in Settings."                                                                                     | -12   |

**`WRITE_RULES`: 3,479, less 81, plus 94, is 3,492 of 3,500.**

| Rule    | From                                                                                          | To                                                                                         | Chars |
| ------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----- |
| Opening | "as favourites, change targets"                                                               | "as favourites, mark days untracked, change targets"                                       | +21   |
| 3       | "A future date takes planned only."                                                           | the same, then " Mark a day untracked only when the person asks, however little is on it." | +73   |
| 4       | "A change replaces another change on the same date."                                          | "A change replaces one on the same date."                                                  | -11   |
| 5       | "and the answer shows it as it is now, with its id."                                          | "and the answer shows it as it is now."                                                    | -13   |
| 5       | "unchanged means nothing needed changing, so nothing was recorded."                           | "unchanged means no change and no record."                                                 | -25   |
| 6       | "Removing entries takes no deletion request: restore_entry puts one back within ten minutes." | "restore_entry puts a removed entry back within ten minutes."                              | -32   |

Two pinned phrases change with the rule they pin: the opening list in `WRITE_RULES`, and "A day counts whole however little is on it, …" in `APP_RULES`. Every other pinned phrase survives. New pins: "Never read it as a low day" and "Mark a day untracked only when the person asks".

## g) Constraints and decisions

**What stays untouched.** Recent items, last amounts, usage dates and the order of suggestions still read an untracked day's entries: the person did eat them. Figures that stay, batches and batch edits, and restore work on entries and never on the mark. The grocery list still counts planned servings on the day, since the food is still to be bought. The mark belongs to the date: copying or moving entries never carries it, and adding an entry to an untracked day never takes it off.

**What changes:** the two averages, positions, gauge, gap, suggestions and fill of that day.

| Rejected                                               | Why                                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| A boolean on `entries`                                 | An empty day has no row to hold it, and a move would carry it                                        |
| A date array on `users`                                | Every mark rewrites the account row, and a range read cannot join it                                 |
| A `days` table with a row per day                      | A row for days nobody marked, only to hold false                                                     |
| `PUT /days/:date/untracked`                            | A second route or a loop for several dates. The assistant and the screen would call different writes |
| Two tools, mark and unmark                             | One boolean says it, as ticking the grocery list does                                                |
| The mark in the header, the Entries row or the summary | Section f, "Why here"                                                                                |
| "Untracked" in all four distance slots                 | The same word four times. Once per block, where the range was, also covers a day without targets     |
| Dimming an untracked day's figures                     | They are true figures. Dimming reads as wrong or broken                                              |

**Non-questions.** No streak, no prompt and no count of untracked days (product rules). No model call. A read-only key sees the mark and cannot set it. Any date can be marked, however old or far ahead, as any date takes entries.

## h) Open questions and risks

> **Assumption:** the average's figure excludes the day even when the person later completes it. They take the mark off themselves. The app does not do it for them.

> **Risk:** a client that compares `untracked === false` breaks against a server without the field. Mitigated by the truthiness rule and a test with the field missing.

> **Risk:** both rule texts are at their caps, `WRITE_RULES` with 8 characters left. The next tool has to trim or argue the cap. Goes into `TODO.md`.

> **Risk:** after Slice 0 the backend's `migrations.test.ts` is red, because the record's CHECK lacks the new action. Migration 0021 is the backend's first commit and turns it green. Nothing merges between them.

## i) Docs

| Doc                                                                        | Change                                                                                                                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/features/days.md`                                                    | New `### An untracked day` after "Where a day stands", the rule's one home. "Where a day stands", "The week's average", Reads, API and Data link to it |
| `docs/features/the-gap.md`                                                 | What the gap is, Filling days, API: an untracked day has none                                                                                          |
| `docs/features/connected-ai.md`                                            | The tool, the counts of tools, the action                                                                                                              |
| `docs/app/day.md`                                                          | New `### Untracked day`. The summary, the week, the fill sheet, Without a connection, Layout                                                           |
| `docs/app/settings.md`                                                     | The Activity line                                                                                                                                      |
| `docs/features.md`                                                         | The Days and Connected AI lines                                                                                                                        |
| `docs/design/link-map.md`                                                  | "untracked day, left out of the average" to `features/days.md#an-untracked-day`, and "marking a day untracked on screen" to `app/day.md#untracked-day` |
| `apps/backend/README.md`, `apps/web/README.md`, `packages/types/README.md` | New files, the migrations, the shapes                                                                                                                  |
| `docs/setup/move-your-data.md`                                             | 33 lines                                                                                                                                               |
| `TODO.md`                                                                  | The approved sentence on FR-DAY-16, with that wording. The nearly full `WRITE_RULES` (known gap)                                                       |

Every changed feature doc is re-stamped in `APP_RULES_SOURCES` once, last.

## j) Implementation plan

Each agent logs its steps to `logs.txt`.

**Slice 0, shared shapes** (`backend-engineer`, first, one commit). Section d's shapes with tests, literal day fixtures given `untracked: false`, and in the web only what the new action needs to compile: the `changeText` case, its two headlines and its fixture.

- `summarizeDay` with the mark on past, today and future gives equal figures and counts, null positions and a null gap.
- Three days of 2000, 2100 and 300 kcal with the 300 untracked average **2050** in both readings, and never 1467. With a fourth empty day the result is the same.
- A day object with no `untracked` field counts.
- `pnpm typecheck` is green. The backend's CHECK test is the one known red.

**Slice 1, backend** (`backend-engineer`), in parallel with slice 2.

In order: migrations 0021 and 0022 with the table lists (`db:generate` leaves no diff), the reads, the write and its route, fill and swap, the recorded write, the tool, the rules, the smoke check, the docs.

- Mark, mark again, unmark: `changedDates` is the date, then empty, then the date, and the day equals the one before the first mark, field for field.
- Several dates across a targets change, with an empty day among them. Another user's day never changes.
- The day through `GET /days/:date`, through the range and through `get_day` are equal between all three.
- Adding, moving, copying and removing entries on an untracked day leaves it untracked.
- Two marks at once, on the real database, both land.
- A replay after the person took the mark off answers the day as it is now and records nothing.
- Recent items, the grocery list and the suggestions of other days are equal before and after a mark.

**Slice 2, web** (`frontend-engineer`), in parallel, on Slice 0's shapes and the fakes.

In order: the write, the hook and the cache helper, `UntrackedDay` and the summary, the week, the average row and Fill days, the page docs.

- The six properties of "What must hold between states". 1, 2 and 4 are measured in a real browser, in both themes.
- Marking makes one request and, with the week sheet closed, no read. The cached week and its average equal the server's answer for the same week.
- The rows' words with the day empty, only planned, without targets, and with an estimate.
- Offline, refused, no answer with Try again, and the failure line that goes when a later mark of the same day lands and stays when another day's does.
- Three days marked in a row through the date arrows, with no toast over the row.

Then `validator` after each slice, `ui-validator` for slice 2 against slice 1's server, `reviewer`, and `documentation-specialist`, called by the orchestrator.

## Resolved defaults (orchestrator, 2026-12-27, owner may veto)

- The word is Untracked.
- No range, gauge, distance, gap or suggestions on an untracked day, whatever its date, and out of both averages.
- Marked by a checkbox under the entries. The week sheet shows the mark and does not set it.
- One tap, no confirmation, and no toast when it lands. This was "with Undo in the toast" until the browser check: on an iPhone the toast covered the control it confirmed and the next day's. The box is its own undo. The app never marks, unmarks or suggests it. An assistant marks only when asked.
- Any date can be marked, up to 42 in one request.
- An untracked day's entries still feed recent items, the order of suggestions and the grocery list.
- The average row says "No days counted" when only untracked days hold entries. The caps on the rule texts stay.
