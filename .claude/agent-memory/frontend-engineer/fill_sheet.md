---
name: Fill sheet (gap slice d, web)
description: What building Fill days taught: stacked sheets hide the parent from queries, an empty alternatives list hangs a waitFor, "under" is a judgement word, the base worktree needs its own install, unreachable "No targets", what moves and what holds
type: project
---

- **A stacked parent sheet is aria-hidden.** While `SwapSheet` sits in `sheet.stacked`, the fill sheet's buttons are found only with `{ hidden: true }`. A harness that picks "the open dialog" must prefer the one holding the stacked body (`[data-swap-body]`), or it reaches into the hidden parent.
- **A fake library with no alternatives hangs the swap tests** in `waitFor` with no useful error. Give the fill world enough meals that `rankCandidates` returns something for every day (`fillWorld()` in `__tests__/fillHarness.ts`).
- **The copy test refuses "under"** as a judgement word. The design's nothingFits line said "under"; it now says "past {upper} kcal". Run the catalog's judgement test before settling a wording.
- **"No targets" never shows through the UI in the seven-day window**, because later days take the shown day's targets. Cover it by rewriting the days read in a jest test, and do not spend browser time hunting it.
- **Decided by the coordinator after review:** Different proposal is a body submit button (`data-submit-mode`, read by FormSheet's `onClickCapture` because jsdom's submit event carries no `submitter`), so the footer is the same in both views. The note comes after the result with no reserved room. A swap to a name of another line count moving the days below by 24 px is accepted (TODO known gap).
- **A proposal arriving takes focus** (first day heading), chosen over a status region: an inserted live region is not announced reliably, and with a focus move it would read twice.
- **Comparing a heading row against a base commit** needs a worktree with its own `pnpm install --offline` in that folder, its own build, and the backend's `CORS_ORIGIN` listing both web ports.
- **Killing servers by /proc environ `PORT=`** also matches your own shell when it exported PORT. Match on the command line (`next start -p`, `next-server`, `node dist/index.js`) and the cwd instead.
- **The seed's `tweak.mjs` is not idempotent** (it adds 10 g each run). Note how many runs a measured figure needs, or the open day closes on a reseed.
- **After a lost answer that landed, a Different proposal or a swap finds nothing**: the landed entries fill the days. Tests of stale removal after Different or a swap use a lost _request_ (timeout without landing); the sheet cannot tell the two apart.
- **A test that waits for "the new proposal"** must wait for the old row to leave the DOM. Focus on a heading and an absent aria-disabled are already true before the request, so those waits pass at once and the next press lands in the guard.
- **An item proposed on two days** is still sent after removing its row on one, so the plan keeps answering 404. Remove every row of the gone item.
- **The proposal owner shot at 390 by 844** cannot show a repeat line and Wednesday's note together with the full proposal; it removes two of Tomorrow's rows first (`shot2.mjs` in the scratchpad).
- **The local DB must be UTF8 with C.UTF-8** (`createdb -E UTF8 -T template0 --locale=C.UTF-8`), or `db:migrate` fails with no message.
