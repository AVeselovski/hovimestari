---
name: Offline strip at the bottom
description: Why the offline strip hangs on the toasts' line, the 34 px height budget, the bottom inset from md, sheets covering it on a phone, and how the between-state sweep was run
type: decision
---

- **Artur chose option (c), December 2026:** the strip over the bottom of the page, on the toasts' own line and box (`styles/toasts.ts`, `offlineStripLine`/`offlineStrip`), one layer under the toast (zShell), so a toast hides it whole and a sheet hides both. Guest pages (`AuthPage`) use the same component with `place="guest"`.
- **Every end room must hold the strip's reach** (height + hang, 42 px on a phone, 58 from md). The plain `pb-12` failed from md (validator: Settings' last card, 10 px), so it is now `--spacing-page-end` (66 px from md), and `components/ui/styles/__tests__/offlineRoom.test.ts` adds the tokens up. A coverage probe that lists only controls and text misses cards: test every box that paints.
- **The height is a budget, not a look.** At `md` the line sits 24 px above the bottom edge, so the strip's top is 24 + height from the bottom. The recipe page keeps only `--spacing-toast-clearance-half` (58 px). At py-2 (38 px) it covered 4 px of Delete recipe at 1280. py-1.5 (34 px) fits exactly. Growing the strip, or its text, needs that page's end room checked again.
- **On a phone any sheet hides the strip** (it is under z-50 on purpose, never over a sheet's buttons). Before the move a short sheet left the old top strip visible behind the scrim. Logged in TODO.md for Artur.
- **`summary-stays` lost its offline term** (40rem to 37.5rem): the strip sits inside the toast room.
- **Sweep kit:** scratch `offline-strip/measure.mjs` marks the in-view elements with `data-p` on the first probe and re-measures those same nodes, else elements entering the viewport filter read as "999 moved". Toast via Groceries "Copy as text". Side insets by `page.addStyleTag(':root{--safe-left:44px!important}')`, which `--page-pad-*` follow.
- **A bottom inset counts from md** (ui-validator, U1): the toasts' line hangs `--safe-bottom` higher, but `<main>` ran to the edge, so an iPad inset of 20 px made the strip cover Delete recipe and Settings' last card. Fixed in one place: `<main>` gets `scrollAreaEnd` (`md:pb-(--safe-bottom)`), not every end-room token, because `--spacing-toast-clearance-half` is a `/ 2` and would halve an added inset. `offlineRoom.test.ts` evaluates each room with insets 0, 20, 21, 34 px.
- **`pnpm build` at the root bakes no `NEXT_PUBLIC_API_URL`**, so a server started on that `.next` signs in but never reads a day. Rebuild `apps/web` with the env from `web.sh` before any live measurement or screenshot.
- **`scroll-padding-bottom` on `<main>` is not free** (U2, left in TODO.md): it also shifts `scrollIntoView({block:"center"})` in RecipeList and would move Day's focus stop online.
