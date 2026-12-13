---
name: Save fault line and the recipe view star
description: Gotchas from making a 500 on a save say "Could not save. Try again.", leaving an owned barcode out of a copy, and giving the log sheet's recipe view its star
type: project
---

- **The web relay's 503 is not a server fault.** `app/api/auth/_relay.ts` answers 503 `server_unreachable` when the backend does not answer. `serverFault()` in `lib/failure.ts` must exclude that code, or reopening the targets gate after a lost backend says "Could not save". TargetsGate.reopen timing out was the symptom.
- **Pick the write kind when calling `useFailureLine(place, kind)`.** "save" turns a 500 into `common.notSaved`. "other" (reads, deletes, copies, grocery removals) keeps "Could not confirm". Only TargetsSheet, FirstRunTargets and useSettingChoice still use `useSaveRefusalLine()`, which words no answer as "cannot be reached". Folding them onto `useFailureLine("form","save")` is in TODO. OwnFoodSheet and PortionSheet moved over.
- **One-tap toasts (`oneTapFailed`, the gap's +) were left on "Could not confirm" on purpose.** That wording is in TODO for Artur. Do not change it without a decision.
- **A favourite kind shown in the log sheet's held lists needs `releaseHeldLists` in its putBack.** The recipe kind lacked it, so a refusal that landed after Back left the row in its starred place. The mutation test "refused after Back" catches it.
- **The view star is generic.** `components/items/useViewStar.ts` serves the meal and recipe views. The wrappers read their lists with `enabled: false` so they never start a fetch.
- **A copy leaves an owned barcode out through `barcodeInOwnFood` on GET /foods/:id.** It is optional in the schema, so an old server reads as false and keeps the old behaviour. Backend equality pads to 14 digits with `lpad`.
- **Seeding an OFF product live without calling Open Food Facts:** insert the food row (source open_food_facts, barcode) and a `food_lookups` row straight into the own DB, and point OFF_BASE_URL at 127.0.0.1:9.
- **Prettier realigns a feature doc's API table at commit,** which changes its appRules hash. Run prettier on the doc before taking the stamp.
- **Not idempotent:** POST /foods and POST /foods/:id/portions take no client id, so a second press after a 500 that landed duplicates. This is in TODO.
- **View stars say their failure on the status line.** `useViewStar` and `useFoodViewState`'s `onFailure` word a failed press with `useFailureLine("status","save")` ("You are offline.", "Could not confirm. Try again.", "Could not save. Try again."). Library's food view gives no `onFailure` and keeps its body line. Measured live: no cut at 320, food view controls move 0 px.
- **The copy's empty barcode must hold while the detail refetches.** `afterOwnFoodSaved` and `afterFoodGone` set `barcodeInOwnFood` on every cached shared detail whose barcode is any form of the own food's (`putBarcodeOwned` in `lib/foodCache.ts`). Without it a second copy pressed during the refetch carried the barcode and was refused.
- **Stopping a live backend started with `npx tsx`:** killing the npx pid leaves the tsx node children serving the port. Find them by `/proc/<pid>/cwd` and the `PORT` in `/proc/<pid>/environ`, and kill those.
