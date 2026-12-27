---
name: untracked-days-web
description: Gotchas from the untracked row on the Day tab, the page scroll hold and its tests
type: project
---

- **A row under the entries looks stray unless it is a row of their form.** A bare `min-h-11` checkbox 32 px under the list read as a loose form field at 390. Four variants side by side settled it: box centred under the 44 px marks, words on the names' line, no gap, rules shared (`-mt-px`).
- **"Untracked" in muted 12 px type was too faint where the range stood.** It takes `text-ink`, as the range does. The week's word stays muted because it stands beside figures.
- **Taking a section away under a pressed row pulls a scrolled page back.** jsdom never shows it. `useScrollHold` holds it, but `scrollHeight` never reads less than the view or than a taller column beside the content, so the reserve must be measured with a view's worth of reserve in place. Wrapping the whole page as the content breaks the sticky summary from `lg`: hold the entries' column only.
- **A checkbox whose label holds a hint reads the hint twice** when `aria-describedby` points at it too. Name it with `aria-labelledby`, as the Fill days rows do.
- **`rerender` with the same element does nothing.** React skips it, so a changed `useSearchParams` mock never shows. Build the element in a function.
- **Next in a worktree:** stop the web server by the process whose cwd is the tree, build, then start. A `pkill -f` on the script's own words stops the script.
- **`putDaysInRanges` alone leaves a week stuck or stale.** It cancels the range's read and clears its stale flag. "The answer holds everything, so read nothing" was wrong: a week on its first read stayed on its loading frame. Always invalidate `dayRanges()` after it, with the default refetch, which reads only a week on screen.
- **A success toast hides the control it confirms on an iPhone.** With a 34 px home indicator the toast lay over the untracked row and the next day's row. A control that shows its own state and is its own undo needs no toast. Emulate the insets with CDP `Emulation.setSafeAreaInsetsOverride`.
- **A scratch database needs UTF8** (`template template0 encoding 'UTF8'`). drizzle-kit swallows the error and only exits 1.
