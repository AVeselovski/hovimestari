import type { RangePosition } from "@hovimestari/types";
import type { GaugeMacro } from "./Gauge";

// ---------------------------------------------------------------------------
// What the week table's day rows and its average row share: the column
// order, the gaps, the figure type and the words a position is spoken in. One
// place, so the average row's cells line up under the days' and speak alike.
// ---------------------------------------------------------------------------

export type Which = "eaten" | "withPlan";

export const MACROS: readonly GaugeMacro[] = ["energy", "protein"];
export const READINGS: readonly Which[] = ["eaten", "withPlan"];

/** The gap before a figure column: 12 px at the start of a macro's group, 8 px inside it. */
export function gapBefore(which: Which): string {
  return which === "eaten" ? "pl-3" : "pl-2";
}

export const FIGURE_TYPE = "font-mono text-sm leading-5 text-ink tabular-nums md:text-base md:leading-6";

/** A figure cell's box: the same in a day row and the average row. */
export const FIGURE_CELL = "h-6.5 pt-1.5 text-right align-top whitespace-nowrap md:h-8 md:pt-2";

/** "No entries", or the average row's "No days counted", across a row's four figure columns. */
export const EMPTY_CELL =
  "h-6.5 pt-1.5 pl-3 align-top text-sm leading-5 whitespace-nowrap text-ink-muted md:h-8 md:pt-2 md:text-base md:leading-6";

/**
 * The room on each side of the rule over the average row: one cell above the
 * rule and one under it, so the average stands apart from Sunday.
 */
export const RULE_GAP_CELL = "h-3 p-0 md:h-4";

/** A gauge cell across a macro's two columns. */
export const GAUGE_CELL = "h-4.5 pt-0.5 pl-3 align-top md:h-5";

/**
 * The table's rows reach the sheet's edges (`rowListTable`). The date column
 * is wider by the left edge and its cell pads back by it (`WEEK_DATE_CELL`).
 * On the right the table has one more column, as wide as the right edge and
 * with no cells of its own: the last cell of every row spans into it and pads
 * back by it (`EDGE_SPAN`, `EDGE_CELL`). Every content column keeps its x and
 * its width, and a row's wash runs edge to edge.
 */
export const EDGE_SPAN = 1;

export const EDGE_CELL = "pr-(--row-bleed-r)";

/** The last macro's group and the last reading in it: what reaches the right edge, from the order `MACROS` and `READINGS` set. */
const LAST_MACRO = MACROS[MACROS.length - 1];
const LAST_READING = READINGS[READINGS.length - 1];

/** The last figure column, whose cell spans into the right edge's column. */
function isLastColumn(macro: GaugeMacro, which: Which): boolean {
  return macro === LAST_MACRO && which === LAST_READING;
}

/** A cell's span and edge class, added to its own class: the extra column and `EDGE_CELL` for the one at the row's end, nothing else. */
export interface EdgeCell {
  colSpan: number | undefined;
  edge: string;
}

/** A cell across a macro's two columns, such as its heading or its gauge: the last macro's spans into the edge. */
export function groupEdge(macro: GaugeMacro): EdgeCell {
  return macro === LAST_MACRO ? { colSpan: 2 + EDGE_SPAN, edge: ` ${EDGE_CELL}` } : { colSpan: 2, edge: "" };
}

/** A figure column's cell: the last column's spans into the edge. */
export function cellEdge(macro: GaugeMacro, which: Which): EdgeCell {
  return isLastColumn(macro, which)
    ? { colSpan: 1 + EDGE_SPAN, edge: ` ${EDGE_CELL}` }
    : { colSpan: undefined, edge: "" };
}

/** The date cell of a day or the average: padded back from the sheet's edge, so the date stays on the column's line. */
export const WEEK_DATE_CELL = "relative p-0 pl-(--row-bleed-l) text-left align-middle font-normal";

/** The date column: its 48 px (80 from md) and the left edge. */
export const WEEK_DATE_COL = "w-[calc(3rem+var(--row-bleed-l))] md:w-[calc(5rem+var(--row-bleed-l))]";

/** The catalog key under `day.week.spoken` for a position, or null for none. Protein's lower bound is its floor. */
export function positionKey(
  macro: GaugeMacro,
  position: RangePosition | null,
): "within" | "above" | "below" | "floor" | null {
  if (position === null) return null;
  if (position.position === "within") return "within";
  if (position.position === "above") return "above";
  return macro === "protein" ? "floor" : "below";
}

/** Where a week falls against today: it holds today, it is over, or it is still to come. */
export type WeekKind = "current" | "past" | "future";

/**
 * The week's kind from the app's today and the week's own dates, never from
 * its days' answers. An unknown today reads as past: the sheet opens only
 * once today is known, so this only satisfies the type, and "past" is the
 * form that claims nothing about today.
 */
export function weekKind(from: string, to: string, today: string | null): WeekKind {
  if (today === null || to < today) return "past";
  if (from > today) return "future";
  return "current";
}
