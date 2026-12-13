---
name: Leaving kinds and sources out of the gap list (design 2026-12-13)
description: Why the fill's leave-out choice is stored on the account as a deny list and applied after candidatesOf; the alternatives rebuild trap; food.source is not a meal source
type: project
---

`docs/design/library-list-left-out.md`: Artur's Calori ready meals flooded Fill days. The choice is two text[] columns on `users` (kinds, saved-meal sources), a deny list, carried in `Me`, written by `PUT /me/list-left-out` only. The assistant write tool was dropped: FR-AI-09 keeps account settings out of an assistant's reach, and the question waits for Artur in TODO.md. Applied by `withoutLeftOut` after `candidatesOf`, before `rankCandidates`.

**Why:** the fill's candidates are chosen on the server, so a device-only filter would not fix proposals; stored on the account, the assistant and every device list the same thing. Deny list so a new source is listed by default.

**How to apply:** `fillAlternatives` must rebuild kept items from the whole library, or a kept item whose kind was just left out answers `fill_item_not_found`. A FavouriteFood's `source` (fineli/off/own) is the catalogue, never a leave-out source. `connected-ai.md` says settings are out of an assistant's reach, so this choice must not live in `PATCH /me/settings`. APP_RULES stands at 11,983 of its 12,000 characters after this change; pay for any rule text by cutting a redundant phrase.
