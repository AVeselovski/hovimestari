# Design review, round 2: `docs/design/ui-feedback-rows.md` at 5e8d3cd

Kept verbatim. Its findings bind the slices they name. The orchestrator took R2-6: the day line reads "1 serving · batch with changes".

# Design review 2: docs/design/ui-feedback-rows.md (5e8d3cd)

Reviewer, 2026-12-05. Read-only review in /home/user/wt-rev-feedback. Round 1 is in `docs/design/ui-feedback-rows-review-1.md`.

Verdict: **CHANGES NEEDED, narrowly.** There is one major finding (R2-1). It needs no architect round: the engineer can take the fix written below into slice 1's brief. The other findings are minor and a nit, and each can go to its slice's engineer as written. Slices 5, 2, 3 and 4 are ready. Slice 1 is ready once R2-1 is added to its brief.

## Round 1, finding by finding

| #   | Asked for                              | In the amendment                                                                                                                                                                                                                                                                                                              | Accepted            |
| --- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1   | Strings that are true without a change | The batch family. The toast is chosen by `cookDiffers(answer.cook.diff)`: `CookWriteResult.cook.diff` exists, and `cookDiffers` counts a servings change. Activity says "from a batch". The title is "A batch of {name}". The app rules say `log_cook` also records a batch made as written. Checked against the three cases. | Yes                 |
| 2   | An iPhone gate that can run            | `::before` on the main control, washed by the control's own `:active`, with no `:has()`. Hit-testing is unchanged.                                                                                                                                                                                                            | Yes, see R2-1       |
| 3   | One row form                           | `rowList` on the list. Every pressable row I named is converted. File names are fixed. Busy and disabled are stated. The complete table is in (f).                                                                                                                                                                            | Yes, see R2-3, R2-4 |
| 4   | The long-press menu weighed honestly   | Weighed in (f) and (g), the gesture libraries named, the assumption marked, an item added to `TODO.md`.                                                                                                                                                                                                                       | Yes                 |
| 5   | Which accident, and the cases          | Open question 1 with its assumption. Today, past day, recents, Undo not exact, batch entries and estimates, all stated. `TODO.md` asks Artur.                                                                                                                                                                                 | Yes, see R2-2       |
| 6   | The mark's wash shape                  | An inner 44 px span (`rowControlWash`). Property 4 measures 44 by 44.                                                                                                                                                                                                                                                         | Yes                 |
| 7   | Icons, legend, estimate, 320 px        | Heroicons named, Lucide redrawn as single paths, a legend in the entry sheet, no spoken word for an estimate, the truncation and segment checks. Catalogue foods get no glyph, which was the owner option.                                                                                                                    | Yes                 |
| 8   | Two assistant strings                  | Both added, with a grep test over `mcp/` and `en.json`.                                                                                                                                                                                                                                                                       | Yes                 |
| 9   | Overlaps with the gap                  | The shared-files table and Risk 3.                                                                                                                                                                                                                                                                                            | Yes, see R2-5       |
| 10  | Slice 5 sooner                         | Wave 1, merged first.                                                                                                                                                                                                                                                                                                         | Yes                 |
| 11  | Reset details                          | Instructions and tests.                                                                                                                                                                                                                                                                                                       | Yes                 |
| 12  | READMEs                                | In (i) and in each slice.                                                                                                                                                                                                                                                                                                     | Yes                 |
| 13  | `role="checkbox"`                      | Declined: the press writes and offers Undo, so a named action says what will happen. Both names are pinned by tests.                                                                                                                                                                                                          | Yes, a fair reason  |
| 14  | Nits                                   | All taken. The requirement wording is in `TODO.md` for Artur.                                                                                                                                                                                                                                                                 | Yes                 |

## What I checked in the new mechanism, and found sound

- **Two press targets in one `<li>`.** `:active` matches the pressed element and its ancestors, never a sibling. A press on the mark makes the mark, the `<li>` and the `<ul>` active, and never `rowMain`, so the body's `::before` stays clear. A press on the body washes `rowMain::before` across the whole `<li>`. The mark has no background at rest, so the mark's column washes too, and its inner span stays clear. The two washes cannot stack, because each is driven only by its own control's state. Hover on the mark does not hover the body.
- **Paint order.** With `isolate` on the `<li>` and `-z-10` on the pseudo-element, the wash paints above the `<li>`'s own background and below all of its content: the mark, the text and the inner wash span. It fills the padding box, and the row's `border-b` stays outside it.
- **In a bottom sheet and in a card.** The pseudo-element is placed against the `<li>`, so neither the popup's drag transform, nor its scroll container, nor a card's rounded border affects it. It never extends past the `<li>`, so nothing overflows. `pointer-events-none` keeps property 8, a tap in the gutter landing on the edge control.
- **"changed batch" and "with changes" in the three cases.**
  - Nothing changed: no "changed" string shows.
  - Only the servings changed: `diff.servings` is set, so both strings are true.
  - The recipe was edited since: the day line follows `cook.differs` as it does today. The toast and Activity describe the moment of logging. The one remaining oddity is already the updated `TODO.md` item.
- **"were not marked eaten."** It states a fact and passes no judgement. It stays true when an entry was marked once and then turned back. Accepted.
- **Merge order 5, then 2, then 1, with 3 and 4 after.** The rebases are real but small:
  - Slice 1 rebases a modified `MarkEatenButton.tsx` onto slice 5's rename to `StateMark.tsx`. Expect a conflict in that one file, as the design says.
  - Slice 1 rebases slice 2's docs and `en.json`.
  - Slice 4 needs slice 2's page doc name, or writes into `as-made-sheet.md`, as stated.
  - The app rules stamps are the one rebase the design does not name (R2-5).

## New findings

### R2-1. Major. (f) `rowMain` and `rowControlWash`, property 12. The wash is invisible in a stacked sheet. Engineer, as written.

`sheetPopupStacked` in `styles.ts` (lines 590 to 597) paints a stacked sheet `bg-surface-raised`, the same token as the wash. The new form washes with `bg-surface-raised`. So in a stacked sheet the wash cannot be seen. These lists sit in stacked sheets:

- **The batch sheet opened from an entry.** `EntrySheet` passes `stacked: cook.sheet`, so the ingredient rows, Put back and Reset are on a raised surface. That is the screen in Artur's second screenshot.
- **The ingredient picker's `FoodRow` search,** stacked on the recipe editor (`RecipeEditorSheet`) and on the batch sheet (`CookSheet`).

Today's button wash has the same gap, so the defect is older than this design. But property 12 ("wash … visible on both") fails on these surfaces, and these are rows the design converts on purpose.

Fix, following the existing `--sheet-card` pattern:

- Add a `--row-wash` variable, set to `surface-raised` at `:root` and in `sheetPopup`, and to `surface` in `sheetPopupStacked`.
- Wash with `before:bg-(--row-wash)` in `rowMain`, and with the same variable in `rowControlWash` and on the week rows.
- Extend property 12: in the batch sheet opened from an entry, and in the picker over the editor, a pressed row is visibly washed in both themes.
- List the variable in `colors.md`.

### R2-2. Minor. Slice 5, docs and app rules. "never marked" also lives outside the catalog. Engineer, as written.

The wording changes only on screen (`day.summary.unmarked`). The same claim stays in four other places, and un-eat makes it untrue:

- `appRules.ts` line 29: "On a past day, planned entries were never marked eaten, and unmarkedCount counts them."
- `docs/features/days.md` line 17.
- `docs/features/quick-logging.md` line 21.
- `docs/app/day.md` lines 50 and 62.

Change: reword all of them to "not marked eaten". Re-stamp `days.md` in `APP_RULES_SOURCES`, since the section on line 29 sources it. Add `days.md` to slice 5's files.

### R2-3. Minor. (f) the week table, slice 1. The press mechanism does not carry over, and the shown-day bar needs a new offset. Engineer, as written.

- **What carries the press.** A week day row's target is the `<tbody>` (its `onClick`). The only button sits in a `th.relative`. A `::before` on that button would therefore be placed against the `<th>`, not the row. `listRow`'s `flex` cannot go on a `<tbody>` either. Change: the week rows keep their `<tbody>`'s own wash. `rowList` on the `<table>` already carries it edge to edge. Gate the hover to `(hover: hover)`, and use `--row-wash` from R2-1. `listRow` and `rowMain` do not apply to the week table.
- **The average row.** (f) lists "the day rows and the average" as "one target per `<tbody>`", but `day.md` says a press on Average picks no day and Tab passes over it. It is a static row with no wash. Correct the table.
- **The shown day's bar.** The bar is `absolute -left-2` inside the `<th>`. Once the `<th>` takes the edge padding, `-left-2` lands outside the panel. Place it at `left: calc(var(--row-bleed-l) - 0.5rem)`. Property 11 already measures where it lands.

### R2-4. Minor. (f) `rowList`. Nested lists bleed twice. Engineer, as written.

`TargetsSection` puts `rowList` on the `<details>`, and the `<details>` holds the "Earlier" `<ul>`. If that `<ul>` also takes `rowList`, it shifts by the bleed again and runs past the card. Add one rule to `### Rows` and to slice 1: only the outermost list of rows takes `rowList`, and a list nested inside one does not.

### R2-5. Minor. (j) shared files. The app rules stamps collide between slices. Orchestrator and engineer.

Slices 5, 2 and 4 each edit `features/*.md` files that `APP_RULES_SOURCES` stamps: `quick-logging.md` (5 and 2), `recipes.md` (2 and 4), and `days.md` (5, per R2-2). Each later merge conflicts on the stamp line. Add a row to the shared-files table: after each rebase, rerun `appRules.test.ts` and re-stamp from the hash it prints.

### R2-6. Nit. Copy, the day line.

"1 serving · changed batch" can be read as a batch that was changed after it was logged, and batches cannot be corrected. "1 serving · batch with changes" says the same in batch words. Artur judges it in the app. No change is needed before building.

## Ready to hand over

- **Slice 5 (un-eat):** ready, with R2-2 and the stamp note in R2-5.
- **Slice 2 (the name):** ready, with R2-5. R2-6 is the owner's call.
- **Slice 1 (rows):** ready once R2-1, R2-3 and R2-4 are added to its brief. None needs a design round.
- **Slice 3 (kinds):** ready.
- **Slice 4 (Reset):** ready, with R2-5. It benefits from R2-1, which lands in slice 1 first.
