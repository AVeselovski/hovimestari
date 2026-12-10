import { secondaryFill } from "./shared";

// ---------------------------------------------------------------------------
// Rows: the one form every list of rows takes. What holds a list says how far
// its rows reach past the column (`--row-bleed-l`, `--row-bleed-r`, in
// globals.css): a page to the screen's edges on a phone and 12px past its
// column from `md` (`rowBleedPage`), a sheet to its own edges (the popup,
// `rowBleedSheet` in sheets.ts), a card to its border (`cardPadClass`). The
// outermost list of rows carries the reach (`rowList`), so every rule the
// list or its rows draw runs that far, and each row pads its first and last
// control back by it, so text stays on the column's line and a press in the
// gutter lands on the row.
//
// A press on a row's body washes the whole row, edge to edge: the wash is the
// main control's own `::before` (`rowMain`), placed against the row
// (`listRow`), so it changes no hit-testing. A press on a secondary control,
// such as the mark or "+", draws only on that control's 44px shape
// (`rowControlShape`). Busy washes the whole row. Disabled washes nothing.
// ---------------------------------------------------------------------------

/** A page's rows: to the screen's edges on a phone (safe areas included), 12px past the column from `md`. */
export const rowBleedPage =
  "[--row-bleed-l:var(--page-pad-left)] [--row-bleed-r:var(--page-pad-right)] md:[--row-bleed-l:var(--row-bleed-column)] md:[--row-bleed-r:var(--row-bleed-column)]";

/**
 * The outermost list of rows (a `<ul>`, a `<details>`, a `<fieldset>`): it
 * reaches past its column by the bleed, so its own rules and its rows' rules
 * run to the edges. A list nested inside one does not take it again. The
 * bleed variables default to 0 (globals.css), so a list outside a page, a
 * card or a sheet reaches nowhere: it is a plain column.
 */
export const rowList = "-ml-(--row-bleed-l) -mr-(--row-bleed-r)";

/** `rowList` on a `<table>`, which does not widen with its margins. */
export const rowListTable = `${rowList} w-[calc(100%+var(--row-bleed-l)+var(--row-bleed-r))]`;

/** A row (`<li>`): the box its main control's wash fills. Its rules are its own. */
export const listRow = "relative isolate flex";

/**
 * The row's main control. It is not positioned, so its `::before` fills the
 * row. It has no background of its own: its press, hover on a device that
 * hovers, focus ring and busy state all draw on that `::before`, behind the
 * row's content. A disabled control washes nothing. A one-element row, such
 * as a `<summary>` that is the whole row, takes both `listRow` and this.
 * The control also carries `data-row-main=""`, a marker tests find a row's
 * main control by. No style reads it.
 */
export const rowMain =
  "before:pointer-events-none before:absolute before:inset-0 before:-z-10 row-press:before:bg-(--row-wash) row-hover:before:bg-(--row-wash) aria-busy:before:bg-(--row-wash) focus-visible:outline-hidden focus-visible:before:ring-2 focus-visible:before:ring-focus focus-visible:before:ring-inset";

/** The row's first control: its target grows into the gutter, and its content starts on the column's line. */
export const rowEdgeStart = "pl-(--row-bleed-l)";

/** The row's last control: its target grows into the gutter, and its content ends on the column's line. */
export const rowEdgeEnd = "pr-(--row-bleed-r)";

/** A control that is the row's first and last, such as a one-target row's main control. */
export const rowEdges = `${rowEdgeStart} ${rowEdgeEnd}`;

/**
 * A box that reaches past the column as far as the rows do, and pads its
 * content back by the same, so its content stays on the column's line: a
 * list's bleed with a row's edges. A header that rows scroll under takes it,
 * so no part of a row shows beside it, and so does a section whose top rule
 * stands among rows' rules, so the rules meet the same edges. Its content is
 * back on the column's line, so a list of rows in it takes `rowList`.
 */
export const rowBleedBox = `${rowList} ${rowEdges}`;

/**
 * The main control's edges, from whether the row has a trailing control.
 * Without one the main control is the row's first and last control and
 * takes both edges. With one it takes the start edge only, and the trailing
 * control, the row's last, carries the end edge (`rowEdgeEnd`).
 */
export function rowMainEdges(hasTrailing: boolean): string {
  return hasTrailing ? rowEdgeStart : rowEdges;
}

/**
 * The focus ring of a row that takes focus from code only, such as a
 * connection after its key is copied: drawn inside the row, since the row
 * reaches the edge of what holds it.
 */
export const rowFocusInset = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus";

/**
 * A secondary control in a row, such as the mark or "+": the attribute its
 * shape's press, hover and focus read (the `control-*` variants in
 * globals.css) and its class, together, so neither is left off. Spread it on
 * the control's element and pass the control's other classes. It draws no
 * ring of its own, since its shape draws it.
 */
export function rowControlProps(className: string): { "data-row-control": ""; className: string } {
  return { "data-row-control": "", className: `shrink-0 focus-visible:outline-hidden ${className}` };
}

/** The focus outline a row's second control draws on the shape inside it, outside the shape's edge. */
const controlFocusOutline = "control-focus:outline-2 control-focus:outline-offset-2 control-focus:outline-focus";

/**
 * The 44px shape inside a row's secondary control, which its focus outlines,
 * so the padding that grows the control's target into the gutter never
 * stretches the shape. The caller sets its rounding and its fill.
 */
export const rowControlShape = `flex size-11 shrink-0 items-center justify-center ${controlFocusOutline}`;

/**
 * An outlined button drawn inside a row's second control, such as Restore:
 * the secondary button's outline and fill on a shape inside the control, so
 * the control's target reaches the row's edge while the outline stays on the
 * column's line. Its press, hover and focus read the control's.
 */
export const rowControlButtonShape = `inline-flex h-12 items-center justify-center rounded-control ${secondaryFill} px-5 text-base font-semibold transition-colors duration-150 control-press:bg-surface control-hover:bg-surface ${controlFocusOutline}`;

/** The fill of a `rowControlShape` with no fill at rest, such as the mark: the row's wash while its control is pressed or hovered. */
export const rowControlWash = "control-press:bg-(--row-wash) control-hover:bg-(--row-wash)";

/**
 * The slot at the end of a row whose one control is a chevron in one state
 * and a word in another, such as Put back on a line left out: one width for
 * both, wide enough for the word, so the row's text wraps the same in each.
 * It also carries the row's edge: the slot's width plus the gutter, padded
 * back by the gutter, so its content ends at the row's content edge.
 */
export const rowTrailSlotEdge = `w-[calc(--spacing(17)+var(--row-bleed-r))] shrink-0 justify-end ${rowEdgeEnd}`;

/**
 * The space between a row's main control's content and its trailing slot,
 * written two ways that must stay equal: as the gap when the slot sits inside
 * the main control (a chevron), and as the main control's end padding when
 * the slot is a control of its own beside it (Reset). The name then wraps the
 * same in both forms.
 */
export const rowMainSlotGap = "gap-2";
export const rowMainSlotPad = "pr-2";

/**
 * A row's favourite star (`RowStar`), laid over the slot its main control
 * keeps for the static star: absolute at the row's end, 44px tall, the glyph
 * at the start of its box. It dims while writes wait. Its place in the row
 * comes from the row's star slot, one of the `rowStarPlace*` recipes.
 */
export const rowStarControl =
  "absolute right-0 flex h-11 items-center justify-start aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

/**
 * Where the star lies in a row whose star slot is 24px wide, centred on the
 * row's height: the glyph's centre 12px before the row's content edge, so the
 * button's box runs from 22px before it to the row's end edge.
 */
export const rowStarPlaceCentred24 = "inset-y-0 my-auto w-[calc(var(--row-bleed-r)+--spacing(8.5))]";

/**
 * Where the star lies in a row whose star slot is 20px wide at the top of its
 * content, as on a food row: the glyph's top 14px under the row's top (the
 * row's 12px padding and the slot's 2px), so the 44px button starts 2px under
 * it, and the glyph's centre 10px before the row's content edge, so the
 * button's box runs from 22px before it to the row's end edge.
 */
export const rowStarPlaceTop20 = "top-0.5 w-[calc(var(--row-bleed-r)+--spacing(8))]";
