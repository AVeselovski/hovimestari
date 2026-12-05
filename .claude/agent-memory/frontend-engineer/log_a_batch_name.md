# Log a batch: the rename (UI feedback slice 2)

- **Owner rule for the batch words:** every string must be true when nothing was changed. "with changes" shows only where the batch differs: the toast picks by `cookDiffers(answer.cook.diff)`, the day line by `cook.differs`. Activity says "from a batch" for every serving with a cook. Owner chose "1 serving · batch with changes" over the design's "· changed batch".
- **APP_RULES (the read text) may not name a write tool.** `appRules.test.ts` fails on `log_cook` in section 9. Say it in WRITE_RULES instead.
- **WRITE_RULES has a 3500-character budget** and sat about 40 under it. A longer rule tips it over: shorten something in the same change.
- **A staged `git mv` rides along with any later commit.** Splitting a slice into Feat, Test and Docs commits, unstage the rename before the first one.
- **The batch guard** (`apps/backend/src/mcp/__tests__/batchName.test.ts`) builds the old phrase from parts and matches it with word bounds, since "was made" contains it.
- **Fix batch: a suffix that must never be cut.** Decision: keep the wording and let it wrap. The catalog tags the suffix (`"{amount} <mark>· batch with changes</mark>"`), `t.rich` renders it as one `whitespace-nowrap` span, and only that line drops `truncate` (`useEntryMeta` returns `{ text, wraps }`). Measured: "· batch with changes" is 129 px, the 320 px row's amount line 141 px, so it fits whole on line two. The owner wanted no dot left dangling, so the separator lives inside the unit.
- **A line clamp cuts at the padding box.** Padding on a `line-clamp-*` element shows the top of the next line. Put the room in margin (the toast title is `my-2.5`). Box height and text top measure identical.
- **The write rules sit at 3470 of 3500** after rule 9 became "changed or as written. Plain servings go in with log_recipe."
- The catalog half of the batch-name guard now lives in `apps/web/messages/__tests__/batchName.test.ts`.
