import { focusRing } from "./base";

// ---------------------------------------------------------------------------
// Chips and tags: a choice chip and the rows chips sit in, in a sheet and on
// a page, a neutral tag beside a name, and a tag a person chose.
// ---------------------------------------------------------------------------

/**
 * A choice chip, such as a unit or a meal's source: a pill 44 pixels tall
 * that never wraps its label. A label longer than its row is cut with an
 * ellipsis at the row's width, so no chip pushes past its row or makes a
 * sheet scroll sideways. Chips sit in one row that scrolls sideways
 * (`sheetChipRow`). The chosen one is in the accent, because chosen is not the
 * same as on target.
 */
export const chip = `inline-block max-w-full shrink-0 truncate rounded-pill border px-4 text-base leading-10.5 font-semibold whitespace-nowrap transition-colors duration-150 ${focusRing}`;
export const chipOn = "border-accent bg-accent text-on-accent";
export const chipOff = "border-field-rule bg-surface-raised text-ink";
/**
 * A row of chips in a sheet's body that scrolls sideways and never wraps. It
 * bleeds through the body's inline padding to the sheet's edges and pads
 * itself back by the same amount (`--sheet-pad-x`), so at rest the first chip
 * lines up with the fields, mid-scroll the chips run to both edges, and at
 * the end the last chip lines up with the fields' right edge. A chip that
 * focus scrolls into view stops at that same edge (`scroll-padding-inline`).
 * Its 4px above and below are the focus ring's room, which the scroll clips.
 */
export const sheetChipRow =
  "no-scrollbar -mx-(--sheet-pad-x) flex scroll-px-(--sheet-pad-x) gap-2 overflow-x-auto overscroll-x-contain px-(--sheet-pad-x) py-1";
/**
 * A `sheetChipRow` that scrolls sideways on a phone and wraps from `md`,
 * where a mouse has no way to scroll a row with no scrollbar. Wrapped, it
 * stays inside the body's padding, and nothing clips its focus rings.
 */
export const sheetChipRowWrapping = `${sheetChipRow} md:mx-0 md:flex-wrap md:overflow-x-visible md:px-0`;

/**
 * A row of chips on a page, such as the recipe list's Favourites and tags.
 * On a phone it keeps one line that scrolls sideways and bleeds through the
 * page's gutter (`--page-pad-left` and `--page-pad-right`, safe areas
 * included) to both edges, padding itself back, so at rest the first chip
 * lines up with the page's content and a chip mid-scroll is cut by the
 * screen's edge alone. From `md` it wraps inside the page's column. Its 4px
 * above and below are the focus ring's room, which the scroll clips.
 */
export const pageChipRow =
  "no-scrollbar -mr-(--page-pad-right) -ml-(--page-pad-left) flex scroll-pr-(--page-pad-right) scroll-pl-(--page-pad-left) gap-2 overflow-x-auto overscroll-x-contain pr-(--page-pad-right) pl-(--page-pad-left) py-1 md:mx-0 md:flex-wrap md:overflow-x-visible md:px-0";

/**
 * A neutral tag beside a name, such as a connection's "Read only" or
 * "Expired": a small hairline pill, never a hue, because it states a fact and
 * is not a choice or a status.
 */
export const tagClass =
  "inline-flex items-center rounded-pill border border-rule px-2.5 py-0.5 text-sm font-medium whitespace-nowrap text-ink-muted";

/**
 * A tag a person chose, with a cross that takes it off, such as a recipe's
 * tag in its editor: a pill in the accent's outline, never a hue.
 */
export const chosenTag =
  "inline-flex max-w-full items-center rounded-pill border border-accent bg-surface-raised pl-4 text-base font-semibold text-ink";

/** The cross at the end of a `chosenTag`: a 44px target. */
export const chosenTagRemove = `inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-ink-muted hover:text-ink ${focusRing}`;
