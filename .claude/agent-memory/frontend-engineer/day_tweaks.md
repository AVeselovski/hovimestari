---
name: Day tweaks round (Added spacing, heading pair, repeat note)
description: Widths that decide the Day heading's Filter and Fill pair, why the fill repeat note cannot be one line at 320, before layouts rebuilt in the page, and a truncated measurement file
type: project
---

- **The "From your library" heading leaves 112 px for its actions at 320.** "FROM YOUR LIBRARY" is 164.4 px, the row 288, gap-x 12. Measured pairs: outlined icon+text at text-base and a 20 px icon 173 px, at text-sm with a 16 px icon and px-2 138 px (fits from 375), plain unoutlined text-sm pair 106 px. Instrument Sans 600: "Filter" 39.3 px at 16, 34.4 at 14; "Fill" 21.8 / 19.1. Decided by the orchestrator (2026-12-13): the outlined small pair (`rowActionButton`), on the heading's line from 375 and wrapping under it at 320, because a plain flex wrap from one mount site is not a workaround.
- **A fill row's repeat note has 191 px at 320, 246 at 375, 261 at 390, 377 at 1280** (beside Swap and remove). No wording with a date is one line at 320, not even "Also on Wed 16 Dec and 2 more.". Two lines (40 px) fit inside the action line's min-h-11, so a 2-line note costs no height; a third line grows the row 99 to 115.
- **The note keeps "and N more" whole with no-break spaces in the catalog**, else it broke as "and 5 / more.".
- **Before figures without a base build:** for a change that only moves or re-classes one element, rebuild the old DOM in the page (move the node back, drop the class) and measure both in one run. It matched the doc's old figures exactly (38 and 82 px scrolls).
- **Never pipe a JSON result through `tail`** when saving it: the head is cut and the file will not parse.
- **A row of two buttons that wraps under a heading needs its own `flex-wrap` too.** At 200 % text on 320 the pair (Filter 72, Fill 57 at 1x) ran 15 px past the row until `dayGapActions` wrapped, putting Fill under Filter.
- **The left-out line comes with the badge and moves the list by its own 28 px.** That is the line's room, not the badge's. Measure the heading, Filter and Fill separately (0 px) and say so.
- **A `next start` launched with `( ... &)` from a Bash call can die when the call ends.** Start it with run_in_background instead.
- **The seeded "today" closes once more entries are added**, so a measuring script that waits for the gap's rows should go to tomorrow.
- **"and N more days" does not fit at 320** (measured 2026-12-13): "tomorrow and 2 more days." alone is wider than the note's 191 px, so notes took 3 lines and rows grew 99 to 115. The note stays "and N more".
- **A date with its year cannot be kept whole in the note at 320** ("Sun 3 Jan 2027", "Sat, Jan 2 2027"): whole, or whole except before the year, both take 3 lines. Only dates without a year get no-break spaces.
- **A measuring build needs `NEXT_PUBLIC_API_URL` at build time** (`http://localhost:<backend>/api/v1`): `pnpm build` without it bakes no API base, and every day reads "This day did not load." with no request reaching the backend.
- **A helper that calls `t("today")` for its caller breaks the orphan keys test**: it only follows literal `t("…")` calls in each namespace's own file. Reverted `dayWordsFrom(t)` for that.
- **Measure across a sheet's save in page coordinates** (add the scrollers' `scrollTop`): Playwright scrolls a button into view to click it, so viewport tops move by the scroll alone.
