# Log a batch: the rename (UI feedback slice 2)

- **Owner rule for the batch words:** every string must be true when nothing was changed. "with changes" shows only where the batch differs: the toast picks by `cookDiffers(answer.cook.diff)`, the day line by `cook.differs`. Activity says "from a batch" for every serving with a cook. Owner chose "1 serving · batch with changes" over the design's "· changed batch".
- **APP_RULES (the read text) may not name a write tool.** `appRules.test.ts` fails on `log_cook` in section 9. Say it in WRITE_RULES instead.
- **WRITE_RULES has a 3500-character budget** and sat about 40 under it. A longer rule tips it over: shorten something in the same change.
- **A staged `git mv` rides along with any later commit.** Splitting a slice into Feat, Test and Docs commits, unstage the rename before the first one.
- **The batch guard** (`apps/backend/src/mcp/__tests__/batchName.test.ts`) builds the old phrase from parts and matches it with word bounds, since "was made" contains it.
