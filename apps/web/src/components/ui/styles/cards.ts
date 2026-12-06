// ---------------------------------------------------------------------------
// Cards: a panel on a page or in a sheet, its padding and its head.
// ---------------------------------------------------------------------------

/** A panel on the page. */
export const cardClass = "rounded-card border border-rule bg-surface";
/**
 * A panel in a sheet. It takes the surface its sheet is not on, so it is
 * filled in a sheet of either ground: a sheet on its own stands on the
 * surface colour, one stacked on another on the raised one.
 */
export const cardInSheetClass = "rounded-card border border-rule bg-(--sheet-card)";
/**
 * A card's padding. A list of rows in it reaches the card's border (`rowList`).
 * Only the row primitives read the bleed variables it sets.
 */
export const cardPadClass =
  "p-5 md:p-6 [--row-bleed-l:--spacing(5)] [--row-bleed-r:--spacing(5)] md:[--row-bleed-l:--spacing(6)] md:[--row-bleed-r:--spacing(6)]";
/** A dense card's padding, set as `cardPadClass` is. Only the row primitives read the bleed variables it sets. */
export const cardPadDenseClass = "p-4 [--row-bleed-l:--spacing(4)] [--row-bleed-r:--spacing(4)]";
export const panelHeadClass = "mb-4 flex items-center justify-between gap-3";
export const sectionTitle = "section-label";
