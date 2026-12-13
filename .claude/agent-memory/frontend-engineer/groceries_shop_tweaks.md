---
name: Groceries shop tweaks
description: Why the offline strip was not laid over the page, how the aisle names stick, the count on the Days line, and the live probes that measured them
type: decision
---

- **The offline strip over the page's top was stopped, not built (December 2026).** Artur then chose the bottom, where toasts show, and it was built: see offline_strip_bottom.md.
- **A sticky heading inside its own `<section>` needs no script.** The section's end carries it away, so there is no hand-over code to write or test.
- **A sticky heading needs a scroll margin on the rows under it.** Without `[&_*]:scroll-mt-10` a Shift+Tab'd row landed 35 px behind the name (measured). The class sits on the `<ul>`, read from `rowsUnderStickyHeading`. At 200% text a wrapping name grew to 105 px, past that margin, so the heading is `truncate`.
- **Move a status line, never remount it.** The count kept its one `role="status"` element, now on the Days line. `text-xs` keeps it inside the label's 18 px line, so it can never grow the line. `text-sm` did not fit the memory-only form at 320 px (254 px wide against 235 free).
- **Probe positions against `<main>`'s content** (`rect.top - main.top + main.scrollTop`). For the before and after comparison, build master first, save the numbers, then rebuild. All rows moving by exactly the removed room (32 px) proved the sticky change itself added 0 px.
- **A Shift+Tab sweep at 200% text at 320 px reports rows under the aisle name that no margin can fix.** There a row's name is one letter wide and the row is taller than the list area, so the browser cannot show it whole. Count only the rows that fit under the name (`rect.height <= main.bottom - heading.bottom`). It is a TODO.md item of its own.
