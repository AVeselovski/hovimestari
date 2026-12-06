---
name: Library foods, row stars, source marks, filters (2026-12-06, revision 1)
description: Why the Library's food search is a server split (own=true) with near folded into Other matches, why the row star overlays the reserved slot, why the star hold keeps data not ids, why WRITE_RULES gains nothing, why marks are FoodRow-only
type: project
---

`docs/design/library-foods.md`, from Artur's iPhone feedback (2026-12-06), revised after review round 1.

- **Split search is a server parameter** (`GET /foods/search?own=true`). Device splits fail: the 30-row cut, and the server's word forms. The near rule is counted on own + catalogue together, so the near list appears for the same words as in Log food.
- **Two sections only** (orchestrator): near list appended inside Other matches, no heading. Log food keeps "Other matches" for its near list. "Close matches" rename was rejected.
- **Row star = 44 px button over the reserved slot**, no text narrows.
- **Star hold keeps the pressed row's data**: `putFavourite` removes an unstarred food from the favourites cache, so an id-only hold has nothing to draw on Foods.
- **WRITE_RULES is at its 3,500 cap** (3,498 on Fill days). "mark favourites" already covers meals. Measure caps on every unmerged branch before adding app-rule text.
- **Record actions need no web guard first**: Activity is read without a run-time parse, `changeText` default case words unknown actions. Don't split a slice for it.
- **Source marks on `FoodRow` only** (orchestrator): entries and suggestions keep `foodKind`.
- **Foods filter = Favourites only**; bounds per 100 g are an owner question.
- **Gotcha (round 2):** `resetQueries` empties the query's own data and `keepPreviousData` reads the same query, so a reset list unmounts its rows. Invalidate when rows must stay. Check query-core before claiming cache behaviour.
- **App-rules base** = the sum of every unmerged line, not the largest branch.

**Why:** each was a fork a reviewer or engineer would otherwise rediscover from the code.

**How to apply:** later Library or food-list work starts from these. Before adding a row control, check the reserved slot. Before naming a heading, grep the catalog. Before parallel slices, list each slice's files and check no file has two owners in one wave.
