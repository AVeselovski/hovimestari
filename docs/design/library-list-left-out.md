# Design: leaving kinds and sources out of the library list and the fill

Status: built on this branch. The amendments below are in force.
Branch: `feat/fill-source-filter`
Requested by: Artur, from real use on his phone (2026-12-13)

## Amendments after the design review (orchestrator, 2026-12-13). These override the text below wherever they differ.

**A1. No assistant write tool in this change.** FR-AI-09 keeps the account and its settings out of an assistant's reach, and this choice lives on the `users` row and in `Me`. `docs/requirements.md` changes only with the owner's yes, so `set_list_left_out`, the `list_left_out.set` change type, its recorded write and its activity text are NOT built. Everything below that names them is dropped. The three read tools still apply the choice through the shared services and still carry `leftOut` in their answers, so an assistant sees what the list leaves out. `APP_RULES` section 12 and `connected-ai.md` stay true as they are. The docs step files the question in `TODO.md` under "needs a decision from Artur": may a connected assistant set what the list leaves out, with the proposed FR-AI-09 wording ("...except what the gap's list leaves out") next to the FR-GAP-12, FR-GAP-02 and FR-AI-07 wordings.

**A2. The screen's own write is a plain settings write.** `PUT /me/list-left-out` follows the pattern of the other `/me` settings writes. It takes the user's row with the lock those writes take, so two concurrent saves cannot interleave.

**A3. Every new field the web reads is safe against an old server.** The web does not parse these answers through Zod (`getMe`, `getSuggestions`, `proposeFill`, `getFillAlternatives` return casts), so a schema default does nothing. Read `listLeftOut`, `leftOut` and `leftOutCount` through one helper that falls back to "nothing left out" and 0. Test it with a raw old-server body run through the real `lib/api` function, not through the schema.

**A4. The line and the badge show the choice the list was built under.** `meQuery` has `staleTime: Infinity`, so a change made on another device would leave the line stale. Once a suggestions or proposal answer has landed, the line and badge read its `leftOut`; before that they read `me`. When an answer's `leftOut` differs from `meQuery`'s, write it into `meQuery` with `setQueryData` so the sheet opens on the choice in force. Slice B owes the across-state test: the answer's `leftOut` changes while `me` does not, and the line and badge follow the answer. `apps/web/src/components/day/DayTab.tsx` prefetches `suggestionsQuery(near, false)` and needs the new key argument too.

**A5. Every suggestions answer carries `leftOut`,** including the early `none` answer for a past day or a day without targets.

**A6. Rule text.** With no write tool, `WRITE_RULES` and section 12 are untouched. Section 10 of `APP_RULES` gains one short clause that the list leaves out what the person chose and that each answer says what was left out. Stay under the 12,000 cap.

## 0. Product decisions the owner may want to shelve

| #   | Fork                                                                                                                                     | Recommendation, and why                                                                                                                                                                                                                                                                                                                                                                             | Cost if flipped                                                                                                                                                                                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1 | Where the choice lives: the device (local storage, sent with each request) or the account (stored on the server, applied by the service) | **The account.** The fill's candidates are chosen on the server, so the choice must reach the service either way. Stored there, the phone, the desktop and a connected assistant all list the same thing with no argument to remember, and an old web build gets the filtered list too. Local storage forgets on a new device and leaves the assistant proposing Calori meals until told each time. | Local storage instead: drop the columns, the migration's column part, `PUT /me/list-left-out` and the write tool; add an optional `leftOut` to the three request shapes and tool inputs; the web keeps the choice per user id in local storage. About half of slice A changes, slice B's hook changes source. |
| 0.2 | What can be left out: kinds (recipes, saved meals, favourite foods) and saved-meal sources, or also recipe tags                          | **Kinds and saved-meal sources.** That covers "leave out Calori" and "leave out meals". Tags do not touch the pain, a person can hold dozens, and they make the sheet long. The stored shape takes a `tags` list later as an additive field.                                                                                                                                                        | Tags now: one more array column, one more group of boxes in the sheet, one more line in `withoutLeftOut` and its tests.                                                                                                                                                                                       |
| 0.3 | The meaning of the stored choice: what is left out (a deny list) or what is listed (an allow list)                                       | **What is left out.** A source added later, or a source typed in a new spelling, is listed until the person leaves it out. With an allow list a new Calori-like source would silently never show.                                                                                                                                                                                                   | Allow list: invert `withoutLeftOut`, and a new source needs a tick before it ever lists.                                                                                                                                                                                                                      |
| 0.4 | Whether a connected assistant may change the choice                                                                                      | **Yes, with a writing key, through `set_list_left_out`, recorded like every change.** It shapes what the assistant's own fill tools answer, and a feature ships with its tools. It is a choice about a list, held on the Day tab, unlike the account settings that stay out of reach.                                                                                                               | Read only: drop the write tool, the record action, the CHECK part of the migration and the `changeText` case. The answers still say what is left out.                                                                                                                                                         |
| 0.5 | Where the control sits: in the "From your library" heading row only, or also inside the fill sheet                                       | **The heading row only**, before **Fill days**. The fill sheet opens from that row, and its days view states what is left out in one line. A second control inside the fill sheet would be a second mount site and a sheet stacked on a sheet.                                                                                                                                                      | Also in the fill sheet: a stacked `FormSheet` in the fill sheet's `stacked` slot, its focus and close rules, and their tests.                                                                                                                                                                                 |
| 0.6 | Meals with no source: their own box ("No source") or not                                                                                 | **No box.** Leaving out Saved meals covers them, and the need is to leave a named source out.                                                                                                                                                                                                                                                                                                       | A box: `sources` takes a null marker, and one more test.                                                                                                                                                                                                                                                      |
| 0.7 | Defect found in passing: a food's `source` (`fineli`, `off`, `own`) is a different field from a meal's source                            | Not a defect, a trap. `itemSource` reads a saved meal's `source` only, and a test pins that a left-out source named `fineli` leaves every food listed.                                                                                                                                                                                                                                              | None                                                                                                                                                                                                                                                                                                          |

## 1. Requirements validation

Verdict: **aligned, with one new requirement proposed.** Nothing in FR-GAP forbids narrowing the list. FR-GAP-02 says the list holds the user's recipes, saved meals and favourite foods. With the person's own choice applied, it holds those they have not left out, which needs wording.

| Requirement             | How this design meets it                                                                   | Note                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| FR-GAP-02               | The list is still the person's library, less what they left out                            | Wording below                                                      |
| FR-GAP-03, 04, 05       | Unchanged. `overCount` counts the listed items only                                        |                                                                    |
| FR-GAP-06               | The rule is unchanged. It ranks fewer candidates                                           | The rule sees only what is listed                                  |
| FR-GAP-08, 09           | The fill, a different proposal and the alternatives use the same candidates as the list    | The fix lives in the service, so no proposal holds a left-out item |
| FR-GAP-11               | A day the listed items cannot close says so, as now                                        | The note names "what is listed" when something is left out         |
| FR-MEAL-04              | The meal's source tag is what a source is left out by                                      | Exact match, as the meal filter compares it                        |
| FR-AI-06, 07, 10        | The three read tools apply the choice and say it. `set_list_left_out` changes it, recorded | FR-AI-07 wording below                                             |
| NFR-AI-02, 03           | One service answers screen and assistant. The write ships with its tool                    |                                                                    |
| Product rule: no advice | The person chooses. The app adds no default and no suggestion of what to leave out         |                                                                    |

**The problem, stripped of the proposed mechanism:** the fill proposes items the person cannot have this week (ready meals from one service), so the proposal is unusable. He needs the candidates the list and the fill draw from to exclude a source, or a whole kind, and to stay that way. The proposed "filter button in the From your library section, persisted client side" is right on placement and wrong on storage: a device-side choice must be sent with three reads from two places, and the assistant would not know it. The placement passes the workaround test: the heading row is the same in every state of the section, by design, and every way into the fill goes through it.

**Changes proposed that were not asked for:** the assistant write tool (0.4), the "what is listed" variants of two empty-state lines (f), and `leftOut` in the three answers. Each is in section h.

**Requirements drift, proposed wording (Artur decides, `docs/requirements.md` is not edited):**

- New **FR-GAP-12**: "The system shall let a user leave kinds of item, and saved meals from chosen sources, out of the gap's list and out of every fill, and keep that choice on every device and for a connected assistant. Anything the user has not left out, such as a source added later, is listed."
- **FR-GAP-02**, folding into the wording already waiting in `TODO.md`: "The system shall show, on any day that has a gap, a list of recipes, saved meals and the favourite foods the user has eaten, from the user's own library and less what the user left out, ranked by how well adding them closes it, without the user asking."
- **FR-AI-07**, add at the end: "…and change the user's targets, and what the gap's list leaves out."

## a) Overview

A person can leave kinds of item (recipes, saved meals, favourite foods) and saved meals from chosen sources out of "From your library". The choice is stored on their account. The one service that gathers the candidates for the list, the fill and the alternatives removes what is left out before the rule ranks anything, so the screen and a connected assistant see the same list and the same proposals. On the Day tab a Filter button in the section's heading row opens a sheet of boxes. A line under the heading says what is left out whenever anything is.

## b) Components and responsibilities

| Component                                                                                                      | Change   | Owns                                                                                                                 | Depends on                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `packages/types/src/listLeftOut.ts`                                                                            | new      | `GAP_KINDS`, `ListLeftOutSchema`, `ListLeftOutBodySchema`, `NOTHING_LEFT_OUT`, `MAX_LEFT_OUT_SOURCES`, `leftOutSize` | `zod` and `MAX_MEAL_SOURCE_LENGTH` from `savedMeals.ts` (no import of `gap.ts`, `days.ts`, `auth.ts`) |
| `packages/types/src/gap.ts`                                                                                    | modified | `itemSource`, `withoutLeftOut`; `leftOut`, `leftOutCount` on `SuggestionListSchema`                                  | `listLeftOut.ts`                                                                                      |
| `packages/types/src/gapFill.ts`                                                                                | modified | `leftOut` on `FillProposalSchema` and `FillAlternativesSchema`                                                       | `listLeftOut.ts`                                                                                      |
| `packages/types/src/auth.ts`                                                                                   | modified | `listLeftOut` on `MeSchema`                                                                                          | `listLeftOut.ts`                                                                                      |
| `packages/types/src/assistantChanges.ts`                                                                       | modified | action `list_left_out.set` and its summary `{ before, after }`                                                       | `listLeftOut.ts`                                                                                      |
| `apps/backend/src/db/schema/users.ts`, `assistantChanges.ts`                                                   | modified | two columns and their CHECK; the action in the CHECK list                                                            |                                                                                                       |
| `apps/backend/drizzle/migrations/0018_list_left_out.sql`                                                       | new      | the columns, and DROP/ADD of `assistant_changes_action`                                                              |                                                                                                       |
| `apps/backend/src/lib/sessions.ts`                                                                             | modified | `meOf` adds `listLeftOut`                                                                                            |                                                                                                       |
| `apps/backend/src/services/reads/gap.ts`                                                                       | modified | applies the choice in `getSuggestions`, `proposeFillFor`, `fillAlternatives`                                         | `withoutLeftOut`                                                                                      |
| `apps/backend/src/services/writes/listLeftOut.ts`                                                              | new      | `setListLeftOut`                                                                                                     | users row                                                                                             |
| `apps/backend/src/routes/users.ts`                                                                             | modified | `PUT /me/list-left-out`                                                                                              | `setListLeftOut`                                                                                      |
| `apps/backend/src/mcp/tools/writes/listLeftOut.ts` (or in an existing writes file)                             | new      | `set_list_left_out`                                                                                                  | `setListLeftOut`, the record wrapper                                                                  |
| `apps/backend/src/mcp/tools/gap.ts`                                                                            | modified | descriptions say `leftOut`                                                                                           |                                                                                                       |
| `apps/backend/src/mcp/appRules.ts`                                                                             | modified | one sentence in section 10, paid for                                                                                 |                                                                                                       |
| `apps/web/src/lib/api/settings.ts`                                                                             | modified | `setListLeftOut(body)`                                                                                               |                                                                                                       |
| `apps/web/src/hooks/useListLeftOut.ts`                                                                         | new      | the choice in force (`me ?? user`), its save                                                                         | `meQuery`, `useAuth`                                                                                  |
| `apps/web/src/components/day/LeftOutSheet.tsx`                                                                 | new      | the boxes, the draft, Save                                                                                           | `FormSheet`, `Checkbox`, `sourcesOf`/`sortedSources`                                                  |
| `apps/web/src/components/day/LeftOutLine.tsx`                                                                  | new      | "Left out: …"                                                                                                        | `useListLeftOut`                                                                                      |
| `apps/web/src/components/day/GapSection.tsx`                                                                   | modified | Filter in the heading row, the line, two empty-state variants                                                        | `FilterButton`                                                                                        |
| `apps/web/src/components/day/FillDays.tsx`, `FillProposal.tsx`                                                 | modified | the line in the days view; the "nothing listed fits" variant                                                         |                                                                                                       |
| `apps/web/src/lib/queryOptions.ts`                                                                             | modified | `suggestionsQuery` keyed by the choice too                                                                           |                                                                                                       |
| `apps/web/src/app/(app)/settings/_components/changeText.ts` (+ a small `listLeftOutChangeText.ts` if it grows) | modified | the record's sentence for `list_left_out.set`                                                                        |                                                                                                       |
| `apps/web/messages/en.json`                                                                                    | modified | the copy in f                                                                                                        |                                                                                                       |

## c) Data model

Two columns on `users`, Drizzle:

```ts
// What "From your library" and the fill leave out: kinds of item, and saved meals by source.
// A deny list, so a source added later is listed. Empty arrays: nothing left out.
listLeftOutKinds: text("list_left_out_kinds").array().notNull().default(sql`'{}'::text[]`),
listLeftOutSources: text("list_left_out_sources").array().notNull().default(sql`'{}'::text[]`),
// ...
check("users_list_left_out_kinds", sql`${t.listLeftOutKinds} <@ ARRAY['recipe','saved_meal','food']::text[]`),
check("users_list_left_out_sources", sql`cardinality(${t.listLeftOutSources}) <= 50`),
```

Migration `0018_list_left_out.sql` (generated, then checked by hand): `ALTER TABLE users ADD COLUMN … DEFAULT '{}' NOT NULL` twice with the two CHECKs, then `DROP CONSTRAINT assistant_changes_action` and `ADD CONSTRAINT` with `list_left_out.set` added, as 0016 did. Existing rows take `{}`: nothing left out, today's behaviour. Rolling back the code leaves the columns unread. No index: read by primary key.

Types, in `packages/types/src/listLeftOut.ts`:

```ts
export const GAP_KINDS = ["recipe", "saved_meal", "food"] as const;
export const MAX_LEFT_OUT_SOURCES = 50;

/** What the list and the fill leave out. Kinds in GAP_KINDS order, sources trimmed, once each, in Finnish order. */
export const ListLeftOutSchema = z.object({
  kinds: z.array(z.enum(GAP_KINDS)),
  sources: z.array(z.string()),
});
export const NOTHING_LEFT_OUT: ListLeftOut = { kinds: [], sources: [] };

/** PUT /me/list-left-out and set_list_left_out: the whole choice, replacing the one stored. */
export const ListLeftOutBodySchema = z.strictObject({
  kinds: z.array(z.enum(GAP_KINDS)).max(GAP_KINDS.length),
  sources: z.array(z.string().trim().min(1).max(MAX_MEAL_SOURCE_LENGTH)).max(MAX_LEFT_OUT_SOURCES),
});
export type ListLeftOut = z.infer<typeof ListLeftOutSchema>;
export const leftOutSize = (l: ListLeftOut): number => l.kinds.length + l.sources.length;
```

In `gap.ts`:

```ts
/** The source an item is left out by: a saved meal's own source. A food's `source` is its catalogue, never this. */
export function itemSource(item: GapItem): string | null;
/** The items the choice keeps, in their order, and how many it took out. */
export function withoutLeftOut(
  items: readonly GapItem[],
  leftOut: ListLeftOut,
): { kept: GapItem[]; leftOutCount: number };
```

An item is left out when its kind is in `kinds`, or when `itemSource(item)` is in `sources`, compared exactly (meal sources are stored trimmed, and the meal filter compares them exactly). Duplicates in a body are dropped by the service, not refused.

## d) API interface

All under `/api/v1`, Bearer. Every change is additive.

| Method | Path                           | Change                                                                                                                                                                            |
| ------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PUT    | `/me/list-left-out`            | **New.** Body `ListLeftOutBodySchema`. 200 with `Me`. 400 `invalid_request`. The whole choice replaces the stored one. Repeating it changes nothing.                              |
| GET    | `/me`, and every session grant | `Me` gains `listLeftOut: ListLeftOut`                                                                                                                                             |
| GET    | `/days/:date/suggestions`      | Answer gains `leftOut: ListLeftOut` and `leftOutCount: number`, the library items the choice took out. `overCount` counts listed items only                                       |
| POST   | `/fills/propose`               | Answer gains `leftOut`. No item of a left-out kind or source is proposed                                                                                                          |
| POST   | `/fills/alternatives`          | Answer gains `leftOut`. No left-out item is offered. A kept item of the proposal that is now left out is still rebuilt, so it never answers `fill_item_not_found` for that reason |

Web-side parsing, for a new web build that meets an old server: `MeSchema.listLeftOut` and the three answers' `leftOut` take `.default(NOTHING_LEFT_OUT)`, `leftOutCount` `.default(0)`. An old web build strips the new fields and gets the filtered list, without the line that says so, for one deploy.

MCP:

- `get_suggestions`, `propose_fill`, `get_fill_alternatives`: no new input. Each answers `leftOut` (and `leftOutCount` for the list). Each description gains: "Items the person left out of the list, by kind or saved-meal source, are never listed or proposed. leftOut names them."
- `set_list_left_out` (write key): input `{ requestKey, kinds, sources }`, the whole choice. Description: "Replaces what the person's library list and every fill leave out: kinds (recipe, saved_meal, food) and saved meals by source, written as the meal has it. Change it only when the person asks." Answers `{ listLeftOut, outcome }`. Recorded as `list_left_out.set` with `{ before, after }` when it changed, nothing when unchanged.

## e) Data flow

1. Day tab renders. `useListLeftOut` reads `listLeftOut` from `meQuery` or, before it lands, the session's user. The line and the Filter badge show from the first frame.
2. `suggestionsQuery(date, includeOver, leftOutKey)` asks `GET /days/:date/suggestions`. The service reads the day, `candidatesOf`, `usesOf` and the user's two columns in parallel, applies `withoutLeftOut`, then `rankCandidates`. It answers the list with `leftOut` and `leftOutCount`.
3. Filter opens `LeftOutSheet` on a draft of the choice. Save sends `PUT /me/list-left-out`. On 200 the hook puts the answered `Me` into `meQuery`. The key's `leftOutKey` changes, so the section reads its list again and never shows a list ranked under the old choice beside the new line.
4. Fill days: `proposeFillFor` and `fillAlternatives` read the stored choice the same way. `fillAlternatives` rebuilds the kept items from all candidates, and ranks the replacement from the kept candidates only.
5. Assistant: the three read tools answer through the same services. `set_list_left_out` calls `setListLeftOut` inside the record wrapper. The person's next read of the Day tab or `/me` shows the change.

`setListLeftOut(ctx, body)`: normalise (kinds in `GAP_KINDS` order, sources deduplicated and sorted with `localeCompare(…, "fi")`), compare with the row, answer `unchanged` with no write, else one `UPDATE users … RETURNING`. One row, no user lock, last write wins. A deleted user answers 404 `user_not_found`.

## f) Frontend architecture

### The heading row of "From your library"

`[From your library]  ……  [Filter] [Fill days]`. Filter is the Library's `FilterButton`, unchanged: the 48 px square with the filter icon, plain while nothing is left out, in the accent with the count on its corner while anything is (each kind and each source counts one). Its name is "Filter" or "Filter, 2 on". The row is the same in every state of the section, so Filter sits in the same place on a loading, closed, empty or listed day. The row grows from 44 to 48 px tall on every state at once, so no state moves against another.

> **Risk:** at 320 px, "From your library", Filter and Fill days must fit one row. The ui-validator measures at 320 and 390. If the heading would wrap, Filter takes `size-11` through a new `iconButtonInRow` recipe in `ui/styles/buttons.ts`, not an inline value.

### The line

Under the heading row, above the Planned line, while anything is left out, small and muted: **"Left out: Calori and Saved meals."** Kinds read "Recipes", "Saved meals", "Favourite foods". Sources are written as the meals have them. The names are joined by `useFormatter().list` with type `conjunction`, kinds first in `GAP_KINDS` order, then sources. It reads the choice from `useListLeftOut`, so it is there from the first frame and does not depend on the list's state. It is not a button: Filter, in the same row above it, is the way to change it.

### The sheet

`LeftOutSheet` on `FormSheet`, titled **"What to list"**. Opened from Filter, focus back on Filter.

1. A muted line: "From your library and Fill days list only what is ticked. So does a connected assistant."
2. Fieldset **"Kinds"**: three `Checkbox` rows, one press target each, 44 px tall: **Recipes**, **Saved meals**, **Favourite foods**. Ticked means listed.
3. Fieldset **"Saved meals from"**, last in the sheet: one row per source the active saved meals name, then each left-out source no meal names any more, all in Finnish order (`sortedSources`). While Saved meals is unticked, every box here is dimmed and takes no press, keeps its tick, and the line "Tick Saved meals to choose sources." shows under the legend. The group shows once the saved meals are read; while they load it shows nothing, and being last it moves nothing above it. With no source at all, the group is not shown.

Footer: **Cancel**, **Save** ("Saving…" while it sends). `footerStart` **List all** ticks every box in the draft. `dirty` is true while the draft differs from the choice in force. A save that fails keeps the sheet and says why in the form's line, through `errors.<code>`, and offline "You are offline. Changes need a connection." The sheet computes nothing: the draft is two sets of ticks.

### Empty states, in `GapSection`

- Nothing listed and nothing past the bound, with `leftOutCount > 0`: **"Nothing to list. Everything in your library is left out."** With `leftOutCount` 0 the existing "Your recipes, saved meals and the favourite foods you have eaten show here." stays.
- Nothing fits and something is left out: **"Everything listed would take the plan past {upper} kcal."** Otherwise the existing line.

### The fill sheet

In the days view, under the description and above "Days to fill", the same `LeftOutLine` while anything is left out. In the proposal, a day with no items while `proposal.leftOut` holds anything says **"Nothing listed fits within {upper} kcal for this day."**, else the existing line. No control in the fill sheet (0.5).

### State

The choice is server state in `meQuery`. `useListLeftOut` exposes `{ leftOut, save(body) }`. `save` puts the answered `Me` into `meQuery` and leaves the `suggestionsQuery` keyed by the old choice to age out. `leftOutKey` is `kinds.join(",") + "|" + sources.join("\n")`. Per-user state stays in the query cache under the layout's `key={user.id}`, never a module global.

## g) Constraints and decisions

- **The exclusion is applied in the service, after `candidatesOf`, before `rankCandidates`.** One place for the list, the fill and the alternatives. `candidatesOf` keeps answering the whole library, because `fillAlternatives` must rebuild a kept item even after its kind is left out.
- **`withoutLeftOut` lives in `packages/types`**, pure and tested, so the web's fakes (`fakeFills.ts`, `fakeLibrary.ts`) call it rather than copy it.
- **`leftOut` in every answer.** The assistant then knows the list is narrowed without a second read, and a proposal says the choice it was made under.
- **No user lock** for the write: it is one update of the user's own row, as archiving and the favourite are.
- **Module order.** `listLeftOut.ts` imports only `savedMeals.ts` for its length constant, and nothing from `gap.ts`, `days.ts` or `auth.ts`, so `auth.ts` importing it adds no cycle. The `gapModules.*.test.ts` files stay green.
- **App rules budget.** `APP_RULES` sits near 11,870 of 12,000. Section 10 gains "Items the person left out of the list are never listed or proposed. leftOut names them." (about 85 characters) and loses "Neither writes anything." (24): each tool's description already says it writes nothing. Net about +61. `WRITE_RULES` (3,496 of 3,500) gets nothing: the write tool's description carries its one rule. Re-stamp `the-gap.md` and `connected-ai.md` in `APP_RULES_SOURCES`.
- **When saved meals merge into foods** (a later brainstorm), what carries over: the stored deny list, the sheet and the line as they are. `kinds` loses `saved_meal` (a migration maps it to whatever marks a ready meal, or drops it), and `itemSource` reads the food's new source or tag instead of the meal's. Nothing else changes, because every caller goes through `withoutLeftOut`. If foods gain tags rather than a source, `sources` becomes `tags` in one additive field. This change adds no meal-only machinery beyond `itemSource`.

### Rejected alternatives

| Alternative                                               | Why it was rejected                                                                                                                 |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Hide rows on the device only                              | The server still proposes Calori meals in Fill days, the actual pain                                                                |
| Local storage, sent as request parameters                 | Three requests from two places carry it, each device keeps its own, the assistant never learns it (0.1)                             |
| A `gap_left_out` table keyed by user, kind and source     | Two arrays on the user's row are read by primary key with the rest of `Me`. A table adds a join and a cascade for at most 53 values |
| A per-call `leftOut` argument on the tools as an override | A second mechanism beside the stored one. The assistant changes the stored one when the person asks                                 |
| Put it in `PATCH /me/settings`                            | Settings are documented as out of an assistant's reach, and this choice is in reach                                                 |
| Recipe tags now                                           | See 0.2                                                                                                                             |

### Non-questions

- Settled by "the assistant gets what the screen gets": the exclusion is in the service, never in a tool or a component.
- Settled by the overlay rule: the sheet is a `FormSheet`; the Filter trigger is the existing `FilterButton`.
- Settled by "no advice": no default left-out kind, no suggestion of what to leave out.
- Settled by the one-deploy rule: every field is additive, with web-side defaults.
- Archived meals' sources are not offered: archived meals are never candidates.

## h) Open questions and risks

1. Should a connected assistant change the choice (0.4)?
   > **Assumption:** yes, `set_list_left_out` with a writing key, recorded. Flip: drop the tool, the record action and its migration part.
2. Do Artur's Calori meals share one source spelling?
   > **Assumption:** yes. If not, each spelling is its own box, and he unticks each. The Library's source chips already show the same split.
3. The two empty-state variants and the fill note variant were not asked for.
   > **Assumption:** ship them, since "Everything in your library would take the plan past…" is untrue while something is left out. Flip: three catalog lines and their branches go.

**Risks:**

- `apps/web/src/lib/invalidation.ts` is 702 lines, over the 500 limit. This change adds nothing there: the save's cache work lives in `useListLeftOut`.
- `GapSection.tsx` is 407 lines. The empty-state branches and the line add about 30. Keep it under 500. `FillSheet.tsx` is not touched.
- `fakeDays.ts` (532) is over the limit. The fake's suggestions and fill routes take `withoutLeftOut` in `fakeFills.ts` or `fakeLibrary.ts`, not in `fakeDays.ts`. `/me/list-left-out` goes where the fake serves `/me`.
- `en.json` is shared by every branch. Rebase before squashing.
- A record action needs a `changeText` case. A web build without it reads the change as one with no lines, which the `never` default already handles.

## i) Docs

- `docs/features/the-gap.md`: new home heading `### Leaving things out of the list` under In detail (what can be left out, deny-list meaning, a new source is listed, the choice is on the account and holds for the fill, the alternatives and an assistant, an example with Calori). "The list" and "Filling days" each link to it in one sentence. How it works: `withoutLeftOut` and `itemSource` under the rule in code, the service order under the candidates, the API table's new row and the three answers' `leftOut`, Data: the two columns. Re-stamp in `APP_RULES_SOURCES`.
- `docs/features/connected-ai.md`: `set_list_left_out` under what an assistant can change and in the write tools table, `leftOut` in the read tools' answers, the record line for the action. Re-stamp.
- `docs/features/saved-meals.md`: one sentence under "Finding a meal by its source" linking the new heading. Re-stamp only if a rules section names it (section 6 and 13 do: re-review them).
- `docs/features/authentication.md`: `Me` gains `listLeftOut`, where `GET /me` is described.
- `docs/app/day.md`: From your library (Filter in the heading row, the line, the two empty-state lines), a new `### The list's filter sheet` section, the fill sheet (the line in the days view, the note variant).
- `docs/app/settings.md`: the record's sentence for the new action, if Activity lists actions.
- `docs/features.md`: the gap's line adds "with the kinds and saved-meal sources the person leaves out left out of both". Connected AI's line adds "changes what the library list leaves out".
- `docs/design/link-map.md`: new row "leaving out kinds and sources, the list's filter, `listLeftOut`" → `features/the-gap.md#leaving-things-out-of-the-list`. Page row "The list's filter sheet" → `app/day.md#the-lists-filter-sheet`.
- `TODO.md`: under needs a decision from Artur, the FR-GAP-12, FR-GAP-02 and FR-AI-07 wordings above, folded into the existing FR-GAP item.

## j) Implementation plan

One branch, one PR, two slices in order. Slice B needs slice A's types.

| Step | Agent                    | Invoked by   | Work                                                                                                                                                                                                                                                                                                                      | Exit check                                                                                                                                                              |
| ---- | ------------------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | backend-engineer         | orchestrator | **Slice A.** `listLeftOut.ts`, `gap.ts`, `gapFill.ts`, `auth.ts`, `assistantChanges.ts` in types; users schema, migration 0018, `meOf`, `setListLeftOut`, `PUT /me/list-left-out`, the three services, `set_list_left_out`, tool descriptions, app rules and stamps; `the-gap.md`, `connected-ai.md`, `authentication.md` | Tests below, `pnpm typecheck lint test`                                                                                                                                 |
| 2    | frontend-engineer        | orchestrator | **Slice B.** `useListLeftOut`, `LeftOutSheet`, `LeftOutLine`, `GapSection`, `FillDays`, `FillProposal`, `suggestionsQuery` key, `changeText`, `en.json`, fakes; `day.md`, `settings.md`                                                                                                                                   | Tests below                                                                                                                                                             |
| 3    | validator                | the engineer | Against section 1 and the invariants below                                                                                                                                                                                                                                                                                | Pass, or 2 cycles then escalate                                                                                                                                         |
| 4    | ui-validator             | validator    | 320 and 390 px, light and dark, a real phone if one is reachable                                                                                                                                                                                                                                                          | Heading row on one line in every state, Filter in the same place across loading, listed, closed, empty and all-left-out; sheet boxes 44 px; line present on first paint |
| 5    | reviewer                 | ui-validator | Diff and docs                                                                                                                                                                                                                                                                                                             | No open critical or major                                                                                                                                               |
| 6    | documentation-specialist | orchestrator | Catalog, link map, `TODO.md`, docs check                                                                                                                                                                                                                                                                                  | `pnpm docs:check` clean                                                                                                                                                 |

### Tests slice A owes

- `withoutLeftOut` on `gapLibrary.ts` with one meal's source set to `"Calori"` (the fixture's `meal()` takes `extra`): leaving out `Calori` takes that meal only; leaving out `saved_meal` takes every meal; a source `"fineli"` left out takes no food (negative); a meal with no source stays when sources are left out; a source not in the list (a new one) stays.
- `rankCandidates` order of what is kept equals the full order with the left-out items removed (the rule is untouched).
- The fill on 100 generated libraries with a random choice: no proposed item is left out, and the existing invariants still hold.
- `fillAlternatives` with a kept item whose kind is now left out: answers alternatives, not 404, and none is left out.
- DB tests: `PUT /me/list-left-out` normalises (duplicates, order, trimming), refuses an unknown kind and 51 sources, repeats as unchanged; `GET /me` and a sign-in grant carry it; suggestions answer `leftOut`, `leftOutCount`, and `overCount` of listed items; propose and alternatives never hold a left-out item; the CHECK refuses an unknown kind written by SQL.
- MCP: `set_list_left_out` records one `list_left_out.set` with before and after, none when unchanged, replays on the same request key, is refused for a read key; the three read tools answer what their routes answer; `appRules.test.ts` length caps and stamps.
- Schemas: `MeSchema` and the three answers parse without the new fields (old server).

### Tests slice B owes

- `GapSection`: Filter shows its count and the line names the choice on the first render, before the list answers (no frame without them). The heading row holds the same children, in the same order, in loading, listed, closed, empty, all-left-out and failed states (across-state). After a save, no row of the list read under the old choice shows beside the new line. The two empty-state variants by `leftOutCount`.
- `LeftOutSheet` (`describeFormSheetContract`): unticking Saved meals dims the sources and keeps their ticks; ticking it again gives back exactly the ticks before (across-state); List all ticks every box; Cancel sends nothing; Save sends the whole choice with unticked boxes as `kinds` and `sources`; a left-out source no meal names is offered; failure keeps the draft.
- `FillDays`: the line in the days view. `FillProposal`: the note variant from `proposal.leftOut`.
- `changeText` for `list_left_out.set`, and the coverage test.
- Catalog tests pass: every new key reached.

## Resolved defaults (orchestrator, 2026-12-13, owner may veto)

- Stored on the account, not the device: one choice for screen, devices and assistant. Veto cost: about half of slice A.
- Kinds and saved-meal sources, no tags: covers the need, tags are additive later. Veto cost: one column and one group.
- Deny list: a new source is listed. Veto cost: invert one function.
- Assistant may change it, recorded. Veto cost: drop one tool and one action.
- One control, in the heading row; the fill sheet states the choice and does not change it. Veto cost: a stacked sheet.
- No "No source" box. Veto cost: one marker and a test.
- Two empty-state lines and one fill note say "listed" when something is left out. Veto cost: three catalog lines.
