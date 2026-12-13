---
name: List left-out choice, web slice
description: The Day tab's Filter and "What to list" sheet: why the list is keyed by the choice, adopting an answer's choice, the 320 px heading row, and the gotchas that cost a round trip.
type: project
---

- **A change of choice drops every cached list.** A list cached under key X can say choice Y (another device changed it). Kept, it is adopted again the moment X is back in force and undoes a save or a proposal's choice. `save` and `adopt` both remove `queryKeys.suggestions()`, then GapSection seeds the adopted list. Each half has a test that fails without it (a neighbour prefetch for save, a Fill days proposal for adopt).
- **Why the suggestions key carries the choice (`leftOutKey`).** An answer says which choice it was built under. Keying the read by the choice means a save reads again and a list built under the old choice can never show. GapSection adopts only the answer on screen, under its current key, and seeds the new key's cache with that same answer, so adopting costs no read and no flash. No epoch or version counter was needed.
- **The 320 px heading row, measured live.** On a PRODUCTION build the heading, Filter and Fill days fit 320 with 0.1 px to spare (a dev build measured 0, another check reported 12: measure, never trust a figure). At 200% root font Filter grows to 88 px and a `whitespace-nowrap` Fill days ran 125 px past the row. The row is now `dayGapHead`, `flex-wrap` with `ml-auto` on the actions, so at large text they drop under the heading. Measure with `document.documentElement.style.fontSize = "200%"`. Recheck at 320 after any copy change there.
- **Production auth in a local browser check.** The web relay reads only `x-real-ip` in production. Add it with `ctx.route` on the web origin's `/api/auth/**` only. A context-wide extra header breaks CORS to the backend.
- **Which answer's choice the line shows.** The line and Filter read the choice from the list on screen during render, and the adopt effect only syncs the cache, so no painted frame pairs rows with another choice's line. A test with a MutationObserver catches the frame; a waitFor never does.
- **Base UI's initial focus in a FormSheet of boxes only.** FloatingFocusManager focuses the first tabbable in the next frame unless a child autofocuses. Without `autoFocus` on the first box, focus jumped off Save in the contract test. `Checkbox` now takes `autoFocus`.
- **A form sheet's Save stays busy as it slides out.** Resetting `saving` before `onClose` fails the shared contract's slide-out test. Keep it true on success, as FillSheet does.
- **jsdom toggles a disabled checkbox on `fireEvent.click`.** A browser does not, so assert `toBeDisabled`, never "the click did nothing".
- **The DayTab prefetch reads near days under the new key.** A test that counts `getSuggestions` calls should count the date it means only.
- **Held rows keep their order on adopt.** A new item is appended after the held rows, not slotted in by rank.
