---
name: untracked-days-web
description: Gotchas from Untracked day on the Day tab, the page scroll hold and its tests
type: project
---

- **A setting under a list must not take the list's row form.** The first build did, because a bare 16 px checkbox 32 px under the list read as a loose form field. The owner then read it as a log item: it washed on hover and flipped from its words. What works: the box on the page's text edge, 14 px words with a semibold name, 24 px under the list and 32 px over the next section, and only the box as the target (`touchHitArea` on a label around a bare `Checkbox`).
- **Words outside a checkbox's label are read twice** when they also name it. Leave them readable all the same: hidden with `aria-hidden`, a finger exploring by touch finds nothing where words are drawn.
- **"Untracked" in muted 12 px type was too faint where the range stood.** It takes `text-ink`, as the range does. The week's word stays muted because it stands beside figures.
- **Taking a section away under a pressed row pulls a scrolled page back.** jsdom never shows it. `useScrollHold` holds it, but `scrollHeight` never reads less than the view or than a taller column beside the content, so the reserve must be measured with a view's worth of reserve in place. Wrapping the whole page as the content breaks the sticky summary from `lg`: hold the entries' column only.
- **A checkbox whose label holds a hint reads the hint twice** when `aria-describedby` points at it too. Name it with `aria-labelledby`, as the Fill days rows do.
- **`rerender` with the same element does nothing.** React skips it, so a changed `useSearchParams` mock never shows. Build the element in a function.
- **Next in a worktree:** stop the web server by the process whose cwd is the tree, build, then start. A `pkill -f` on the script's own words stops the script.
- **`putDaysInRanges` alone leaves a week stuck or stale.** It cancels the range's read and clears its stale flag. "The answer holds everything, so read nothing" was wrong: a week on its first read stayed on its loading frame. Always invalidate `dayRanges()` after it, with the default refetch, which reads only a week on screen.
- **A success toast hides the control it confirms on an iPhone.** With a 34 px home indicator the toast lay over the box and the next day's box. A control that shows its own state and is its own undo needs no toast. Emulate the insets with CDP `Emulation.setSafeAreaInsetsOverride`.
- **A scratch database needs UTF8** (`template template0 encoding 'UTF8'`). drizzle-kit swallows the error and only exits 1.
