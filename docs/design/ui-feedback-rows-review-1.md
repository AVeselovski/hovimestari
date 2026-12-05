# Design review 1: docs/design/ui-feedback-rows.md (656de35)

Reviewer, 2026-12-05. Read-only review in /home/user/wt-rev-feedback. Verdict: **CHANGES NEEDED** (5 major, no blocker).

The design is careful and mostly accurate against the code. Its catalog keys, the `plannedOne` toast, `cookDiff` and `lineMarks`, the `rowTrailSlot` slot, the status endpoint (planned is allowed on every date, eaten refused only ahead) and Base UI 1.8.0's component list all check out. Item 7 builds nothing, and its proposals are concrete. Five things need the architect before slices 1 and 2 go out. The new name says something false in three of the places it lands. The iPhone gate in slice 1 cannot run in the order the plan gives it. The row form leaves rows on the old form while saying none are left. The swipe argument misses a long-press menu that the installed library ships. And un-eat answers one of two readings of "I log stuff as eaten accidentally" without saying which.

## Verified claims (true against the code)

- Base UI 1.8.0 (`@base-ui/react`, read in the pnpm store): accordion through tooltip, with no swipe row. `swipe` appears only in drawer, toast and internals.
- `MarkEatenButton`: the eaten mark is a `role="img"` span today. The circle is a button. `focusOnEaten` exists.
- `useEntryActions.markIds` sends `"eaten"` only. Its Undo sends `"planned"`. `toast.plannedOne` ("Marked {name} planned.") and `toast.undo` exist.
- `POST /entries/status`: `entry_eaten_in_future` is the only status refusal, so planned is accepted on past days, today and future days.
- Every "as made" catalog key in the copy table exists with the text shown. `day.row.asMade` renders only when `entry.cook.differs`.
- `cookLinesOf`, `draftLineOf`, `lineMarks` and `cookDiff` work as (e) describes. A note is not compared.
- Un-eat costs 3 taps today: open, Planned, Save. Delete costs 2 and has Undo.
- `Entry.food.source` is in `fineli | open_food_facts | user`, `FoodSummary.isOwn` is `row.userId === userId`, and `isEstimate` is `kind === "estimate"`.
- The link map has five "as made" rows (56 to 59 and 198). `appRules.ts` has "as made" on lines 55 and 78.
- The Day tab's `lg` column gap is 40 px, so a 12 px bleed cannot reach the summary.

## Findings

### 1. Major. (f) Item 5, (d) MCP, copy table. "with changes" is false where no change was made. Architect.

`useAddActions.logCook` shows `toast.loggedAsMade` for every batch, with no check on the diff. The Activity part `servingsAsMade` renders whenever the record says `asMade: true`, and `recorded/entries.ts:90` sets that for every entry with a cook, differing or not. `TODO.md` line 117 already records that the two "as made" surfaces mean different things. "As made" was true either way. "With changes" turns that ambiguity into a false statement:

- A batch logged only to spread its servings over days, with nothing changed, toasts "Logged Shakshuka with changes, on 3 days."
- Activity reads "2 servings with changes" for a batch made as written, and keeps saying it after the recipe is edited to match.
- The sheet's title "Log Shakshuka with changes" stands over a sheet where nothing has been changed. 0.8 accepts this for the submit button only.
- App rule 9 would read "logged with changes, which the screen calls Log with changes". An assistant may then send `log_recipe` for an unchanged batch spread over days, and lose the shared batch.

Change: choose wording that is true in every case, or make each string conditional on the diff.

- Toast: `diff` empty on the answer → "Logged a batch of {name}." Otherwise → "Logged {name} with changes."
- Activity: use the batch noun ("2 servings from a batch"), which is always true. This also settles `TODO.md` line 117 one way. Say so and remove or update that item.
- Title: "A batch of {name}", or "Log a batch of {name}", with the entry points still labelled "Log with changes" if Artur likes the pair "Log" and "Log with changes". The design's own candidate B wording fits the title, the toast and Activity, where A does not.
- App rules: "A cook is one batch made from a recipe, with its own lines and the servings it gave. The screen calls logging one Log with changes. Use it also for a batch made as written whose servings go on several days."

Recheck every row of the copy table against "nothing changed", "only the servings changed" and "the recipe edited since to match".

### 2. Major. (j) slice 1, Risk 4. The real-iPhone gate cannot run before the conversion as planned. Architect.

Risk 4 says the ui-validator checks property 3 "on the real iPhone first, before any other list is converted". In the plan, slice 1 is one engineer pass that converts every list. The ui-validator runs only after the validator passes, and it is an agent in a container, so it has no iPhone. Only Artur has one, and he sees a change after it merges, or through the local HTTPS runbook (`TODO.md` line 256 says that runbook is unproven on an iPhone). So the order the risk depends on cannot happen.

Two changes, either of which works. The first removes the risk altogether.

- **Do not depend on `:has()` reading `:active`.** Put the wash on a pseudo-element of the main control that spans the `<li>`. The `<li>` gets `relative isolate`. The main control gets `before:absolute before:inset-0 before:-z-10 before:pointer-events-none active:before:bg-surface-raised`, and the hover form is gated to `(hover: hover)`. Plain `:active` on the control is what washes the row today on Artur's phone. `pointer-events-none` keeps hit-testing unchanged, which protects property 8. The focus ring and the busy state go on the same pseudo-element (`focus-visible:before:ring-2 before:ring-inset`, `data-[busy]:before:bg-surface-raised`). There is then no fallback to name. Section (g) and Risk 4 currently name two different fallbacks, and (g)'s ("today's look: the main button's own wash") contradicts `rowMain` "no background of its own".
- If `:has()` stays: split slice 1 into 1a (the recipes, `EntryRow` and one log-sheet list, merged, then Artur checks it on his phone) and 1b (every other list). Write that check into the step table as Artur's.

### 3. Major. (f) Items 2 to 4, "Lists that take the form", "Stay as they are". The app keeps a second row form, and list-level rules stay inset. Architect.

- **Rules drawn by the `<ul>` do not bleed.** `EntryList` draws the rule above the first row as `border-t` on the `<ul>`. `CopyEntriesSheet` does the same. `ConnectionActivitySheet` uses `border-y`. `TargetsSection` uses `-mx-2 divide-y` on the `<ul>`. The design keeps "which rules a list draws". With the bleed on each `<li>`, the Day list's top rule stays at x = 16 while every rule under it runs to x = 0. That is the screenshot's complaint, kept on the first line. Change: put the bleed on the list, not on each row. A `rowList` recipe on the `<ul>` (`-ml-(--row-bleed-l) -mr-(--row-bleed-r)`) and the edge padding on the row's first and last controls give one mount site, and `border-t`, `border-y` and `divide-y` all bleed with no per-list change. Property 1 should then say "every rule of a list".
- **Pressable rows left on the old form:**
  - `FoodDetail`'s `PortionRow`: a full-row button with `hover:bg-surface-raised active:bg-surface-raised` and a pencil, in the food sheet. It is a row of things with a press target, not a table.
  - `WeekTable`'s day rows: `<tbody>` with `cursor-pointer hover:bg-surface-raised active:bg-surface-raised`, in the week sheet. This is the inset wash Artur described. The brief named the week sheet.
  - `TargetsSection`'s "Earlier" `<summary>`: `-mx-2 … rounded-control … hover:bg-surface-raised`, inside the same card as the converted rows.
  - The copy sheet's "All entries" checkbox above the list.

  Either convert them (`PortionRow` as a one-target row, the week rows' wash as a full-width row inside the table, the summary as a `listRow`), or list them with a reason. Then drop "None keeps the old one" from Non-questions.

- **File names.** The connection rows live in `ConnectionRows.tsx` (`rowClass`), not `ConnectedAiSection.tsx`. Add it to slice 1's files. `OwnFoodSheet`'s portion list is static and can stay as a table.
- **States the wash must cover.** `FoodRow` keeps `bg-surface-raised` on the button while `busy` ("the row stays pressed"). Under the design that state would wash the body only, which is the old look. `CookServings` rows can be `disabled`. Say that busy washes the whole row, and that a disabled or `aria-disabled` main washes nothing. Add both to the unit tests.

### 4. Major. (f) Item 8, (g) Rejected alternatives. The swipe survey misses the installed library's long-press menu. Architect (text only).

Base UI 1.8.0 ships `context-menu`. Its trigger opens on a 500 ms long press on touch. It sets `WebkitTouchCallout: 'none'`, cancels on a move (so it gives way to a scroll and to the sheet's drag), and has the keyboard and focus semantics of `Menu`. It is a maintained, accessible quick-action surface already pinned in the app, with no new dependency and no hand-built gesture layer. That is exactly what Artur asked about with "if the ui libs used allow for it". The rejected-alternatives table weighs only a visible "…" `Menu`.

The design's conclusion can still stand. Long press is hidden like a swipe, every action still needs a visible path, and an iPhone long press near text needs `select-none`. Say this honestly. Add a row to (g) for "Base UI `ContextMenu` on long press", with the reason it is not built now. Add a `TODO.md` line naming it as the library-backed route if Artur still wants quick actions after slices 4 and 5. While editing that paragraph:

- Name the general gesture libraries (`motion`'s drag with direction lock, `@use-gesture/react`). They are maintained, but a swipe row on either is still assembled by hand.
- Mark "delete and leave out are rare" as an assumption. Nothing in the app measures it, and Artur listed both.

### 5. Major. Section 1 "The problems", 0.12, (h). Which accident un-eat fixes. Architect (an open question with its assumption, and two lines).

"I often log stuff as eaten accidentally" has two readings:

- (a) A stray tap on the empty circle on the Day tab.
- (b) The log sheet logs eaten on today and past days by default (`quick-logging.md` line 45), when he meant to plan.

"Log" suggests (b). One-tap un-eat repairs both after the fact, so slice 5 is worth building either way. But (b) has a cause that a one-tap repair leaves in place. Add an open question with an assumption. For example: "Assumption: both happen. Slice 5 repairs either. Whether the log sheet's Eaten default on today should change is Artur's call, filed in `TODO.md`."

In the same section, state what un-eat does in each case the brief raises. The status endpoint allows all of them.

- **Past day.** The entry becomes planned. Eaten falls. The "N planned entries were never marked eaten." line appears or counts it, which is now slightly untrue because it was marked once. **Mark all eaten** appears in the Entries row. Copy stays in place, by `dayEntriesActions`.
- **Undo is not exact.** By `quick-logging.md` line 61, the re-mark records a new eaten time. An accidental un-eat on last Tuesday, undone, moves that food to the front of recent items and makes its amount the last amount. Accept it and say so, or have the Undo carry the old `eatenAt`. The second needs a server change, so accepting it is likely right.
- **Batch entry and estimate.** Both are ordinary entries for status. Say so.
- **Today.** A planned entry dated today follows later edits of its food (the planned rewrite). An un-eaten entry joins that set until it is marked again.

### 6. Minor. (f) row form, `rowEdgeStart`. The mark's round wash and the growing target conflict. Engineer.

Inline padding on the mark's `<button>` makes its `rounded-pill` background a 60 by 44 pill. The same happens to the square "+". Say the wash goes on an inner 44 px span, or the target grows by a `touchHitArea`-style pseudo-element. Property 4 should measure the shape: the washed box is 44 by 44.

### 7. Minor. (f) Item 1. Kind glyphs: the icon set, the legend, the estimate. Engineer, except the last bullet, which is the owner's choice.

- The app's icons are Heroicons v2 outline paths (book-open, shopping-bag, magnifying-glass), drawn at stroke 1.5. `Icon.tsx` names no source. Lucide is a second visual language, drawn for stroke 2 and built from several SVG elements. `Icon` takes one `d`, so `user-round`'s circle and `cooking-pot`'s parts must be merged into one path. Name the set the app uses in `Icon.tsx`'s header. Say the Lucide glyphs are redrawn as single paths and matched optically to the Heroicons at 16 px. Heroicons has no pot, cutlery or apple, so the mix is forced and fine.
- The legend sits on the Library segments and the log sheet's headings, but the mixed list Artur looks at is the Day tab, which has no legend. Teach the glyph where a first-time user goes to ask: the entry sheet (and the food sheet) shows the same glyph beside the kind's word. That is one line on screens that already exist.
- Estimate: "≈" in the glyph slot, "Estimate" in the amount line, and "≈" on both figures make four marks. A screen reader hears "Estimate" from the spoken kind word and again from the amount line. Drop the spoken kind word for an estimate, since the amount line already says it.
- 320 px: the glyph does not take room from the name, because it sits on the amount line, which is right. But `EntryRow`'s amount line is `truncate`, so "2 × Medium piece · 110 g" or "1 meal · " plus a long source loses about 22 px. Add to slice 3's ui-validator check: no amount line newly truncates at 320 with the longest fixtures. Also add the Library segments at 320 with their glyphs.
- Owner option worth stating in 0.1: mark only the three exceptions, and leave a catalogue food (the most common row) with an empty slot. That removes "an apple reads as fruit" on "Monihyväsämpylä". The person for own food stays the weakest metaphor. Keep it as open question 4, and let the entry sheet's word teach it.

### 8. Minor. (d) MCP. Two assistant strings are missed. Engineer.

`save_cook_as_recipe`'s description (`mcp/tools/writes/cooks.ts:76`, "Save a batch logged as made as a new recipe") and the `cookId` parameter's describe (`writes/entries.ts:91`) both say "logged as made". Add them to slice 2's list. Make the slice's negative test a grep over `apps/backend/src/mcp` for "as made", and not only over rendered strings.

### 9. Minor. (h), (j). Overlaps with the gap. Orchestrator and engineer.

The gap's slice (d) also edits `hooks/useEntryActions.ts` and `DayTab.tsx`, which slice 5 edits too. Risk 3 names only the rows. Add slice 5 to Risk 3. The wave plan's "slices 1 and 2 share nothing" is not quite true: both edit `day.md`, `log-sheet.md`, `recipe.md`, `settings.md` and the link map. Say "they share docs, so rebase the second".

### 10. Minor. (j) order. Slice 5 waits behind the riskiest slice. Orchestrator.

Un-eat is Artur's sharpest pain, the smallest slice and independent of the row form. Run it in wave 1. Slice 1 then rebases `StateMark` onto the row form, which costs one file.

### 11. Minor. (f) Item 6, slice 4. Reset details. Engineer.

- A note-only change is no difference (`cookDiff`), so it shows no mark and no Reset, and `resetLine`'s note case has no path in the UI. Say so. The unit test can stay.
- A changed row changes from one `<button>` (body plus chevron) to a body button plus Reset. The picker returns focus through `INGREDIENT_ROW_ATTRIBUTE`, so that attribute must sit on the body button in both forms. Add a test: open, change, Done, and focus is on that row's body.
- A changed row loses its chevron while it still opens. That matches the "+" rows. Name it in the page doc.
- Copy: "Reset {name} to the recipe's line" could be "Reset {name} to the recipe", which is shorter and true for a swapped food too.

### 12. Minor. (i) Docs. READMEs for slices 1, 3, 4 and 5. Engineer.

`apps/web/README.md` lists `MarkEatenButton.tsx` (renamed in slice 5), `FoodRow.tsx` with "Yours" (slice 3), `IngredientRows.tsx` (Reset, slice 4) and `Icon.tsx` and `styles.ts` (slices 1 and 3). It also needs the new `KindMark.tsx` and `itemKind.ts`. (i) lists the README for slice 2 only. `docs/app/colors.md` could list the kind glyphs among `ink-muted`'s uses.

### 13. Minor. (f) Un-eat, designed. StateMark semantics. Engineer.

A mark that toggles one state is a checkbox. `role="checkbox"` with `aria-checked`, named by the entry, would let a screen reader say "Shakshuka, eaten, checked". "Mark Shakshuka planned, button" makes a listener infer the state. This is optional. If the design keeps two names, add a test that the eaten mark is a button with the planned name and that the future mark is still not a button. The second is already listed.

### 14. Nit.

- 0.14 overstates app rule 8. It says "Put the recipe's own words for an amount in written", not "always fill `written`".
- Proposal 2 "can never hide information" is too strong. Words "5 g" beside 10 g record what the recipe said. "Hides only words that restate or contradict a weight" is accurate.
- Section 1: FR-REC-11 and FR-REC-12 keep "log a recipe as made". Offer Artur the wording ("log one batch of a recipe with its own amounts") instead of declaring no drift. The decision is his.
- Slice 1 sets the bleed on "the sheet body recipes". Setting it once on the `BottomSheet` popup, where `--sheet-pad-x` applies, is one site. The `Checkbox` needs a way to carry `data-row-main` on its `<label>`.

## Answers to the brief's questions, in short

1. Each item answers the owner's problem. No swipe is a defensible call, but its record is incomplete (finding 4). Un-eat targets one of two accidents (finding 5).
2. The accident is symmetric and covered by Undo. The new costs are a stray tap on a past day's check and an Undo that is not exact. Both are acceptable but must be stated (finding 5). The status endpoint allows every case.
3. The row form is not yet one form (finding 3). The `:has()` risk is real and its gate is unrealisable (finding 2). Rows with two targets are specified exactly (0.5), with a shape caveat (finding 6). Nothing nested: the stars are spans and the copy sheet's checkbox is the row's label. Negative margins inside sheet padding do not overflow the scroll container. The chip rows already use the same trick.
4. Glyphs: adequate with a legend where the mixed list is, a text alternative already planned, the app's set is Heroicons, and they stay off the macro hues and the accent (finding 7).
5. The name is false without a change (finding 1). No API field changes, and the catalog renames are web-only, so the one-deploy rule holds.
6. Reset is right: in the Put back slot, the whole recipe line, an across-state test that fails on the unfixed code (finding 11 for the gaps).
7. The plan is sound in shape (findings 9 and 10). The docs list is nearly complete (finding 12).
8. Item 7 is concrete, honest about cost, and builds nothing.
9. False claims: the fallback in (g), "None keeps the old one", `ConnectedAiSection`, "share nothing", app rule 8's wording, and the MCP strings list.

## Ready to hand over

- **Slice 4 (Reset):** ready, with finding 11 taken by the engineer. It depends on slice 2 only for the page doc's file name. If slice 2 is held, write it into `as-made-sheet.md` and let slice 2 rename the doc.
- **Slice 5 (un-eat):** ready once the architect adds finding 5's open question and the past-day and Undo lines. The code plan is right as written. Findings 9, 10 and 13 are for the engineer.
- **Slice 3 (kinds):** ready with finding 7 taken by the engineer, the owner option noted.
- **Slice 2 (the name):** not ready. Finding 1 needs the architect.
- **Slice 1 (rows):** not ready. Findings 2 and 3 need the architect. Finding 6 is for the engineer.
