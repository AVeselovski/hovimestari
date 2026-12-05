---
name: Batch line reset
description: Slice 4 of the UI feedback design (Reset on a changed batch line): the body-identity decision and the traps met measuring and mutating it.
type: project
---

# Reset a changed line (feat/batch-line-reset, 2026-12-05)

- **The open form of an ingredient row always wraps its body button in one `div.flex`**, with or without Reset. That keeps the body the same DOM button when a line turns changed, so the picker's `returnFocusTo` opener is still connected after Save. Giving the wrapper a key per form (or a different element) remounts the body and focus is lost: the mutation `body_remounts` proved the focus test catches it.
- **Reset is a plain `btnText` in `rowTrailSlotEdge`, not `rowControlProps`.** `rowControlProps` adds `focus-visible:outline-hidden`, which kills btnText's own ring, and shell.md exempts plain text buttons. The body takes `pr-2` in the Reset form so the name's width equals the chevron form's (`gap-2` + slot).
- **The strips above and under Reset/Put back in the slot press nothing.** Filed in TODO.md (Ready to pick up). Growing the buttons changes the box the two must share.
- **`resetLine` rebuilds with `{...draftLineOf(from), id, fromLineId, leftOut}`**, the same key order as `cookLinesOf`, so the sheet's `dirty` (a JSON compare) goes back to clean after a reset.
- **Mutation runners: Jest prints no ✓/✕ list when it runs more than one suite.** Count failures from `● suite › test` lines, or every mutation reads as green.
- **On the recipe page the page's own `[data-recipe-figures]` sits behind the batch sheet.** A sweep must scope the figures card to the sheet's dialog, or "the card holds" passes on the wrong card.
- **`data-row-trail`** marks the end slot (chevron span, Put back, Reset) for tests and sweeps.
