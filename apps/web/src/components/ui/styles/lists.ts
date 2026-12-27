import { zPageHeader } from "./base";
import { rowBleedBox, rowEdgeEnd } from "./rows";

// ---------------------------------------------------------------------------
// Lists: the line a list shows in place of its rows, the Day tab's Entries
// head, a list's heading that stays in view, and the lines inside a row of a
// list.
// ---------------------------------------------------------------------------

/**
 * A list's heading that stays at the top of `<main>` while its rows scroll
 * under it, such as an aisle's name on the grocery list. It sticks inside
 * its own section, so the section's end carries it away and the next
 * section's heading takes its place with no jump. Its background is the
 * page's, solid, and it reaches as far past the column as the rows do
 * (`rowBleedBox`), so no part of a row shows beside or behind it. Its bottom
 * edge is the list's top rule, so the rows under it start where they would
 * under a plain heading and a list (`rowsUnderStickyHeading`). The 8px over
 * its words come out of the gap above it (`-mt-2`), so at rest nothing
 * moves, and stuck it keeps that room under the page's header. Needs a gap
 * of at least 8px above it. Its words stay on one line and a name too long
 * for it is cut with an ellipsis, so at a large text size it never grows
 * past the rows' scroll margin. The heading's accessible name is still the
 * whole text. No shadow.
 */
export const stickyListHeading = `section-label sticky top-0 ${zPageHeader} ${rowBleedBox} -mt-2 truncate border-b border-rule bg-bg pt-2 pb-2`;

/**
 * The rows under a `stickyListHeading`. A control focused by the keyboard or
 * by script stops below the heading, not behind it. The heading is 35px
 * tall: 8px over its words, which overlap the gap above it, its 18px line,
 * 8px under it and its 1px rule. 40px leaves a focus ring clear.
 */
export const rowsUnderStickyHeading = "[&_*]:scroll-mt-10";

/**
 * The line a Day tab column's heading sits on: 16px on a phone, 20px from
 * `md`, as the summary's macro heads. From `lg` the summary and the entries
 * stand side by side, and both columns' first headings sit on this line at
 * the column's top, so they line up (`dayEntriesHead`).
 */
export const dayHeadLine = "flex min-h-4 items-center md:min-h-5";

/**
 * The "Entries" row: 44px, so "Mark all eaten" keeps its target and the row
 * is the same height with and without it. Below `lg` the heading and the
 * button sit on the row's middle. From `lg` they sit on its top line, the
 * summary's `dayHeadLine`, and the button's target hangs below its words.
 * The list starts at the same place either way.
 */
export const dayEntriesHead = "flex min-h-11 items-center justify-between gap-3 lg:items-start";

/** The "Entries" heading: on the row's middle below `lg`, on the summary's head line from `lg`. */
export const dayEntriesHeading = "section-label lg:flex lg:min-h-5 lg:items-center";

/** "Mark all eaten" in `dayEntriesHead`: from `lg` its words on the row's top line, its 44px target below them. */
export const dayEntriesHeadButton = "lg:items-start";

/**
 * The group at the end of `dayEntriesHead`: "Mark all eaten", then "Copy"
 * last, so Copy stays where it is when Mark all eaten leaves.
 */
export const dayEntriesActions = "flex gap-4";

/**
 * The library list's heading row: `dayEntriesHead`, except that it wraps.
 * While the heading and its actions fit, they share one 44px line. When
 * they do not, on a 320px phone or at a large text size, the actions drop
 * under the heading and stay at the row's end, so nothing reaches past the
 * row's edge.
 */
export const dayGapHead = "flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:items-start";

/**
 * The group at the end of `dayGapHead`: Filter, then Fill, two
 * `rowActionButton`s. Closer than `dayEntriesActions`, because each button's
 * own edge already sets it apart. They share the heading's line from 375px.
 * On a 320px phone, and at a large text size, the group wraps to a line of
 * its own under the heading, at the row's end. At a text size where the two
 * no longer fit side by side, Fill wraps under Filter, so nothing reaches
 * past the row's edge.
 */
export const dayGapActions = "ml-auto flex flex-wrap items-center justify-end gap-2";

/**
 * "Copy" in `dayEntriesActions`: a 44px target both ways. Its word is
 * shorter than that, so the target grows leftward into the gap and the word
 * stays at the row's end.
 */
export const dayEntriesCopyButton = `${dayEntriesHeadButton} min-w-11 justify-end`;

/**
 * The row under a day's entries that marks the day untracked: a row of that
 * list to the eye, so it reads as part of the day. As tall as an entry's row,
 * its box centred under the entries' marks and its words on their names'
 * line: the 44px mark and its 4px put a name 48px in, and so do 12px, the
 * 20px box and the 16px gap. Its content stays there on an empty day.
 */
export const dayUntrackedRow = `flex min-h-16 flex-1 items-center gap-4 py-2.5 pl-[calc(var(--row-bleed-l)+--spacing(3))] ${rowEdgeEnd}`;

/**
 * A recipe line's name and amount: the amount under the name on a phone, and
 * in a column of its own, 15rem wide at most, before the name from `md`.
 */
export const ingredientGrid = "grid min-w-0 flex-1 gap-x-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]";

/**
 * A food's source line, one row for every source. Its least height is a
 * link's 44 px target, so an own food's line, which has no link, stands as
 * tall as a Fineli food's, and what follows starts at the same place.
 */
export const foodSourceRow = "flex min-h-11 flex-wrap items-center gap-x-3 text-sm text-ink-muted";

/** The one line a list shows in place of its rows, such as "Meals you save appear here.": 48px tall. */
export const listLine = "py-3 text-base text-ink-muted";

/**
 * The room a list keeps while it loads or cannot be read: one `listLine`
 * tall, the least a loaded list takes, so a short list never moves what
 * sits under it when it arrives.
 */
export const listLineFrame = "min-h-12";

/** The dot between two facts on one line, such as "Serves 2 · 25 min": a little more room on each side than a space gives. */
export const midDot = "mx-1";
