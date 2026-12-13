// ---------------------------------------------------------------------------
// Lists: the line a list shows in place of its rows, the Day tab's Entries
// head, and the lines inside a row of a list.
// ---------------------------------------------------------------------------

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
 * they do not, at a large text size, the actions drop under the heading and
 * stay at the row's end, so nothing reaches past the row's edge.
 */
export const dayGapHead = "flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:items-start";

/**
 * The group at the end of `dayGapHead`: Filter, a 44px icon button, then
 * "Fill days". Closer than `dayEntriesActions`, because the button's own
 * edge already sets it apart, and so the group and the heading share one
 * line on a 320px phone. At the row's end on a line of its own too.
 */
export const dayGapActions = "ml-auto flex items-center gap-2";

/**
 * "Copy" in `dayEntriesActions`: a 44px target both ways. Its word is
 * shorter than that, so the target grows leftward into the gap and the word
 * stays at the row's end.
 */
export const dayEntriesCopyButton = `${dayEntriesHeadButton} min-w-11 justify-end`;

/** "Fill days" in `dayGapActions`: `dayEntriesCopyButton` on one line. A row too narrow for it wraps the group whole. */
export const dayGapFillButton = `${dayEntriesCopyButton} whitespace-nowrap`;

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
