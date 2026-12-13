---
name: Entry added line
description: The entry sheet's "Added" line: short times by timeStyle, a trailing note flips the form-sheet contract, the account zone is synced to the device, Playwright from the global root, the open placement question.
---

- **`hour: "numeric"` writes "0:30" and "7:30" in en-GB.** `formatMomentTime` now uses `timeStyle: "short"`, the language's own short time: "07:30" British, "0.30" Finnish, "2:30 PM" American. Why: a padded 24-hour clock is what a British or Finnish reader expects.
- **A note after the last field breaks `form-ends-in-line`.** The form-sheet contract then wants `endsInLine: false`, and the body keeps its 16 px. The added line costs 32 px for that reason (20 own + 12 given back).
- **The account zone is the device's, kept in step at start-up.** `syncDeviceTimeZone` writes the device's zone to the account once per app start, and every screen reads the account (`accountTimeZoneOf`, shared by `useAccountTimeZone` and `TodayProvider`), so all screens show one zone. Never claim the account zone differs from the device's in practice. A live run proves "not UTC" by running the browser in Europe/Helsinki on a UTC machine. Jest proves "the account, not the device" with two zones.
- **Playwright is not in the workspace.** Run scratch scripts with `NODE_PATH=$(npm root -g)` from outside the repo.
- **The page doc's "recipe entry shows its whole form at 390 by 844" was already untrue for a two-line name** (a 50 px scroll before this change). Measure OLD against NEW in the same build by stripping `createdAt` with `page.route` on `/api/v1/days/**`.
- **Open:** Artur decides whether the line stays under the date or moves into the header note after the kind (TODO.md). Why: under the date it is a scroll away on most phone sheets.
