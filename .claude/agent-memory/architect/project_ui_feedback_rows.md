---
name: UI feedback 2026-12-05 (rows, kinds, name, reset, swipe)
description: Why no swipe rows, why kind is a glyph, "Log with changes", item 7 withdrawn by Artur and his stance on written text going out of step
type: project
---

`docs/design/ui-feedback-rows.md` (2026-12-05). Swipe rows rejected: Base UI 1.8.0 has no swipe row (only Drawer/Toast dismiss), the React packages are single-maintainer, and after un-eat moved onto the eaten check (one tap, Undo) and Reset went into the batch row's trailing slot, a swipe saves one tap on two rare actions. Kind = ink-muted glyph at the start of the amount line on every entry/library row (Lucide pot, utensils, user-round, apple; "≈" for estimates), replacing "Yours". "Log as made" -> "Log a batch" after review 1 (first draft "Log with changes" was false for unchanged batches); tool names (`log_cook` etc.) kept. Rows: container sets `--row-bleed-l/r`, `rowList` on the `<ul>` carries the negative margins (so list-level rules bleed too), the wash is the main control's `::before` against a `relative isolate` `<li>` (no `:has`), a secondary control washes only an inner 44 px span. Catalogue foods get no glyph (an apple read as fruit on bread).

**Why:** Artur asked for swipes only "if done properly"; finanssi's hand-built gesture/overlay history and NFR-UX-05 weigh against hand-building. Hue is reserved, so kind cannot be colour.

Item 7 ("as written" optional) was withdrawn mid-design: the field was already optional (schema nullable, unit "None"). Artur's word: written words drifting from the amount is the person's job; proposals live in the design doc, none built. Check the schema before believing a "required" complaint: the cause was app rule 8 telling assistants to always fill `written`, giving "5 g · 5 g".

**How to apply:** new list rows use `listRow`/`KindMark`; don't reopen swipe without a maintained library primitive; don't rename MCP tools for copy changes.

Review 1 lessons (orchestrator, 2026-12-05): (1) every copy string must be true in the no-change case; check each against "nothing changed", "only servings changed", "recipe edited since to match", and see which surfaces render unconditionally (`useAddActions.logCook` toast, Activity `asMade` for every cook entry). (2) A gate that needs Artur's iPhone cannot sit inside a pipeline step: agents have no device; design so the mechanism does not need one. (3) "One form" claims need a grep for every `hover:bg-surface-raised`/`border-t` on lists, including `<ul>`-level rules, tables and `<summary>`. (4) Check the installed library's full component list for the asked capability (Base UI `context-menu` long press) before saying "the library has none". (5) An owner's symptom ("logged as eaten by accident") can have two causes; name both with an assumption.
