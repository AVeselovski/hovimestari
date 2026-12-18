---
name: Edit batch (web)
description: Gotchas from building Edit batch and the batch sheet's edit mode
type: project
---

- The edit sheet must send a batch's lines back in their stored order with their stored fromLineId (also one naming a recipe line gone since). The server's "Made on alone recomputes nothing" depends on a date-only save equalling the stored lines field for field. editLinesOf once reordered to recipe order; the backend review caught it.
- CookSheet.tsx sits at about 497 lines. Any addition there needs a split first (useCookFocus.ts was moved out for this).
- Fixture portion ids in cookDraft tests must be uuids, or CookEditBodySchema refuses the body with a vague form error.
- Jest path patterns are regexes: `src/app/(app)/...` matches nothing. Pass a substring such as `settings/__tests__/recipeChangeText`.
- Playwright keyboard emulation (visualViewport.height override + resize) reads inset 0 unless the field is scrolled into view before the touchscreen tap.
- A Playwright-stubbed PUT needs an Access-Control-Allow-Origin header, or the web sees a network failure.
- After adding catalog keys, delete apps/web/tsconfig.tsbuildinfo and messages/en.d.json.ts and run `npx next typegen`, or tsc rejects the new keys.
