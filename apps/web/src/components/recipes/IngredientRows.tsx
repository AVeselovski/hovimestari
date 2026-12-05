"use client";

import { Icon } from "@/components/Icon";
import {
  btnText,
  errorTextClass,
  ingredientGrid,
  listRow,
  rowEdges,
  rowEdgeStart,
  rowList,
  rowMain,
  rowMainEdges,
  rowMainSlotGap,
  rowMainSlotPad,
  rowTrailSlotEdge,
} from "@/components/ui/styles";
import type { FoodSource } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { useLineAmount, type LineAmountParts } from "./lineAmount";

// ---------------------------------------------------------------------------
// IngredientRows: a recipe's lines, in the order they were added. Each line
// shows its amount in the monospaced face ("4 × Medium piece · 240 g",
// "2 cloves · 10 g", "400 g") and the food's name, its note muted under it. On a
// phone the amount sits under the name, so a long name and a long amount
// each have the row's width. From md the amount is a column of its own
// before the name. A line not counted shows its own words for the amount,
// if any, and "Not counted". A line whose food is gone says so under it.
// No line shows figures: rounded one by one they would not add up to the
// recipe's (the figures card shows those).
//
// The rows take the one row form (styles.ts, Rows): their rules run to the
// edges of the page, sheet or card, and a press on a row's button washes the
// whole row. Put back is the last control of a line left out, and carries
// the row's edge itself.
//
// On the recipe page the rows only show. In the editor each row is a button
// at least 56 pixels tall that opens the line to change it, and a refusal
// of a save that names a line shows under that line.
//
// A line can carry a muted line of its own under its name (`mark`), such as
// what a batch changed in it. A line left out (`leftOut`) stays in its
// place, struck through and muted, and shows every line it showed before,
// so the row keeps its height and no row above or under it moves. It is not
// a button: Put back stands where the chevron stood, and carries the row's
// attribute, so focus finds the row's one control in either state. A line
// that differs from the recipe's (`resettable`) keeps its body button, which
// still opens it and carries the attribute, and Reset stands where the
// chevron stood, drawn as Put back is. Where
// lines can be left out, every row ends in one slot of one width
// (`rowTrailSlotEdge`, reaching the row's edge), which holds the chevron,
// Put back or Reset, so a name takes the same lines in every form however
// long it is. The slot carries `data-row-trail=""`, a marker tests and
// measurements find it by. No style reads it.
// ---------------------------------------------------------------------------

/** A line as the rows show it. */
export interface IngredientRowLine extends LineAmountParts {
  id: string;
  /** The food of a counted line. */
  food: { name: string; source: FoodSource; retired: boolean; deleted: boolean } | null;
  /** The name of a line not counted. */
  name: string | null;
  note: string | null;
  /** A muted line under the name and the note, such as "Changed. Recipe: 60 g". */
  mark?: string | null;
  /** The line is left out: struck through and muted, with Put back in the chevron's place. */
  leftOut?: boolean;
  /** The line differs from the recipe's: Reset stands in the chevron's place, given `onReset`. */
  resettable?: boolean;
}

export interface IngredientRowsProps {
  lines: readonly IngredientRowLine[];
  /** Makes each row a button that opens its line. */
  onOpen?: (index: number, opener: HTMLElement) => void;
  /** A refusal that names a line, by its index, shown under that line. */
  refused?: { index: number; line: string } | null;
  /** An id prefix, so a refused line's message can be named. */
  idPrefix: string;
  /** Puts a left-out line back. Given with lines that can be left out. */
  onPutBack?: (index: number) => void;
  /** Puts a changed line back to the recipe's. Given with `onPutBack`, since Reset takes the same slot. */
  onReset?: (index: number) => void;
}

/** The attribute each row's element carries, with the line's id, so focus can find it again. */
export const INGREDIENT_ROW_ATTRIBUTE = "data-ingredient-row";

export function IngredientRows({
  lines,
  onOpen,
  refused,
  idPrefix,
  onPutBack,
  onReset,
}: IngredientRowsProps): ReactElement {
  const t = useTranslations("recipes.page");
  const tEditor = useTranslations("recipes.editor");
  const amountOf = useLineAmount();
  return (
    <ul data-ingredient-rows="" className={rowList}>
      {lines.map((line, index) => {
        const amount = amountOf(line);
        const gone =
          line.food === null
            ? null
            : line.food.deleted
              ? t("foodDeleted")
              : line.food.retired
                ? line.food.source === "fineli"
                  ? t("foodRetiredFineli")
                  : t("foodRetiredProduct")
                : null;
        const refusal = refused?.index === index ? refused.line : null;
        const refusalId = `${idPrefix}-line-${index}-refusal`;
        const leftOut = line.leftOut === true;
        const lineName = line.food?.name ?? line.name ?? "";
        // What was written stays readable under the strike: muted, never hidden.
        const ink = leftOut ? "text-ink-muted line-through" : "text-ink";
        const body = (
          <span className={ingredientGrid}>
            <span className="min-w-0 md:order-2">
              {leftOut && <span className="sr-only">{tEditor("leftOutSpoken")} </span>}
              <span className={`block text-base break-words ${ink}`}>{lineName}</span>
              {line.note !== null && <span className="block text-sm break-words text-ink-muted">{line.note}</span>}
              {line.food === null && <span className="block text-sm text-ink-muted">{t("notCounted")}</span>}
              {gone !== null && <span className="block text-sm text-ink-muted">{gone}</span>}
            </span>
            {amount !== "" && (
              <span
                className={`mt-0.5 block font-mono text-sm break-words tabular-nums md:order-1 md:mt-0 md:text-base ${ink}`}
              >
                {amount}
              </span>
            )}
            {/* Last on a phone, under the amount it is about. From md under the name, beside the amount's column. */}
            {line.mark != null && (
              <span data-line-mark="" className="block text-sm break-words text-ink-muted md:order-3 md:col-start-2">
                {line.mark}
              </span>
            )}
          </span>
        );
        const chevron = <Icon name="chevronRight" className="size-5 shrink-0 text-ink-muted" />;
        // A line nothing can open, on the recipe page, is a static row: the row
        // itself pads its content by the row's edges and takes no wash.
        const still = !leftOut && onOpen === undefined;
        // Rows whose lines can be left out end in one slot of one width, whatever it holds.
        const slotted = onPutBack !== undefined;
        const resettable = !leftOut && slotted && line.resettable === true && onReset !== undefined;
        // The end of an open row's body: nothing when Reset stands beside it, else the chevron, in the slot when there is one.
        const trail = resettable ? null : slotted ? (
          <span data-row-trail="" className={`flex items-center ${rowTrailSlotEdge}`}>
            {chevron}
          </span>
        ) : (
          chevron
        );
        return (
          <li
            key={line.id}
            className={`${listRow} ${still ? rowEdges : ""} flex-col border-b border-rule last:border-b-0`}
          >
            {leftOut ? (
              <div data-left-out="" className={`${rowEdgeStart} flex min-h-14 w-full items-center gap-2 py-2.5`}>
                {body}
                {/* As tall as a thumb needs and no taller than the row it stands in. */}
                <button
                  type="button"
                  {...{ [INGREDIENT_ROW_ATTRIBUTE]: line.id }}
                  aria-label={tEditor("putBackNamed", { name: lineName })}
                  data-row-trail=""
                  onClick={() => onPutBack?.(index)}
                  className={`${btnText} ${rowTrailSlotEdge} -my-1.5 whitespace-nowrap`}
                >
                  {tEditor("putBack")}
                </button>
              </div>
            ) : onOpen ? (
              // One wrapper in both forms, so the body stays the same button when
              // Reset comes or goes, and a sheet it opened returns focus to it. The
              // wrapper stays unpositioned, so `rowMain`'s ::before fills the <li>.
              <div className="flex w-full items-center">
                <button
                  type="button"
                  {...{ [INGREDIENT_ROW_ATTRIBUTE]: line.id }}
                  aria-description={tEditor("lineOpens")}
                  aria-describedby={refusal !== null ? refusalId : undefined}
                  aria-invalid={refusal !== null || undefined}
                  data-row-main=""
                  onClick={(e) => onOpen(index, e.currentTarget)}
                  className={`${rowMain} ${rowMainEdges(slotted)} flex min-h-14 min-w-0 flex-1 items-center ${rowMainSlotGap} py-2.5 text-left ${resettable ? rowMainSlotPad : ""}`}
                >
                  {body}
                  {trail}
                </button>
                {resettable && (
                  // Drawn as Put back is, in the same slot, so the name wraps the same in every form.
                  <button
                    type="button"
                    aria-label={tEditor("resetNamed", { name: lineName })}
                    data-row-trail=""
                    onClick={() => onReset?.(index)}
                    className={`${btnText} ${rowTrailSlotEdge} whitespace-nowrap`}
                  >
                    {tEditor("reset")}
                  </button>
                )}
              </div>
            ) : (
              <div {...{ [INGREDIENT_ROW_ATTRIBUTE]: line.id }} className="flex min-h-12 items-center py-2.5">
                {body}
              </div>
            )}
            {refusal !== null && (
              <p id={refusalId} className={`${errorTextClass} ${still ? "" : rowEdges} pb-2.5`}>
                {refusal}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
