"use client";

import { Icon } from "@/components/Icon";
import { KindLine, KindWord } from "@/components/items/KindMark";
import { RowStar } from "@/components/items/RowStar";
import { busyRing, listRow, rowMain, rowMainEdges, rowStarPlaceTop20 } from "@/components/ui/styles";
import { foodNameLangs, useFoodNameLanguage } from "@/hooks/useFoodNameLanguage";
import { formatKcal, formatMacroGrams } from "@/lib/foodFormat";
import { sourceKind } from "@/lib/itemKind";
import type { FoodSummary } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement, ReactNode } from "react";

// ---------------------------------------------------------------------------
// FoodRow: one food in a list, a button that opens its detail. The name in
// the user's food-name language, the other language's name under it when it
// differs, then the energy and protein per 100 g in the monospaced face,
// after the food's source mark: a person for an own food, a database for a
// Fineli food, a barcode for an Open Food Facts product
// (components/items/KindMark.tsx). Every known source has a mark, so the
// rows' lines start at one x, and the name says the source after it. A
// source this build does not know draws with no mark.
// "per 100 g" is always shown, and it never splits: where the line wraps,
// the basis moves down whole. A star marks a favourite. At least 56px tall,
// and a long name wraps, hyphenated in its own language, rather than
// running out of the row. The star's column is always there, so starring a
// food never narrows its text and never moves a row below it.
//
// A list may pass `meta`, a line in place of the per-100 g figures, such as
// "Last 200 g" in the recent items, and `trailing`, a control beside the
// row's button inside the same `<li>`, such as the "+" that logs it again.
// A button never sits inside another.
//
// The row takes the one row form (styles/rows.ts): a press on the button
// washes the whole row, and a `trailing` control is the row's last, which
// carries the row's edge itself.
//
// A row given `star` has a star control in the star's place instead
// (components/items/RowStar.tsx), which marks or clears the favourite
// without opening the food. It lies over the place the button keeps, so the
// row's text has the same width with it and without. A press on it never
// opens the food, and a press on the row never turns it.
// `star` and `trailing` cannot be combined: the star is laid out to the
// row's end edge, where a `trailing` control would sit.
//
// `busy`: what the row opens is being read. The row stays pressed and a ring
// turns in the star's place, the same size, so nothing in the row moves.
// `description` says what a press does, for assistive tech.
// ---------------------------------------------------------------------------

export interface FoodRowProps {
  food: FoodSummary;
  onOpen: (food: FoodSummary, opener: HTMLElement) => void;
  /** A line in place of the per-100 g figures, such as "Last 200 g". */
  meta?: ReactNode;
  /** A control beside the row's button, such as "+". It is the row's last control: it carries `rowEdgeEnd`, and pads its start by the room between it and the row's button, so no strip between the two presses nothing. */
  trailing?: ReactNode;
  /** What the row opens is being read: the row shows it, and says so to assistive tech. */
  busy?: boolean;
  /** What a press does, such as "Opens it to edit.", read after the row's name. */
  description?: string;
  /** The row's own star control: a press marks or clears the favourite. Without it the star is a mark. */
  star?: { held: boolean; onToggle: () => void };
}

/** The attribute a row's button carries, so focus can find it again after the detail closes. */
export const FOOD_ROW_ATTRIBUTE = "data-food-row";

/**
 * A selector for the row `opener` belongs to, inside the list that holds it,
 * so focus returns to that row when one food shows in two lists.
 */
export function rowSelectorOf(opener: HTMLElement, attribute: string): string | null {
  const key = opener.getAttribute(attribute);
  if (key === null) return null;
  const list = opener.closest("[data-list]")?.getAttribute("data-list");
  const row = `[${attribute}="${CSS.escape(key)}"]`;
  return list ? `[data-list="${CSS.escape(list)}"] ${row}` : row;
}

export function FoodRow({ food, onOpen, meta, trailing, busy = false, description, star }: FoodRowProps): ReactElement {
  const t = useTranslations("foods.row");
  const lang = foodNameLangs(food, useFoodNameLanguage());
  const kind = sourceKind(food);
  // The star is drawn as a mark in the button, unless the row has its own star control.
  const mark = star === undefined;
  return (
    <li className={`${listRow} items-center border-b border-rule last:border-b-0`}>
      <button
        type="button"
        {...{ [FOOD_ROW_ATTRIBUTE]: food.id }}
        data-row-main=""
        aria-busy={busy || undefined}
        aria-description={description}
        onClick={(e) => onOpen(food, e.currentTarget)}
        className={`${rowMain} ${rowMainEdges(trailing !== undefined)} flex min-h-14 min-w-0 flex-1 items-start gap-3 py-3 text-left`}
      >
        <span className="min-w-0 flex-1">
          <span lang={lang.name} className="block text-base font-medium break-words hyphens-auto text-ink">
            {food.name}
          </span>
          <KindWord kind={kind} />
          {food.otherName !== null && (
            <span lang={lang.other} className="mt-0.5 block text-sm break-words hyphens-auto text-ink-muted">
              {food.otherName}
            </span>
          )}
          {meta != null ? (
            <KindLine kind={kind} className="mt-1 text-sm text-ink-muted" textClassName="break-words">
              {meta}
            </KindLine>
          ) : (
            <KindLine kind={kind} className="mt-1 text-sm text-ink-muted" textClassName="font-mono tabular-nums">
              {t.rich("figures", {
                kcal: formatKcal(food.per100g.energyKcal),
                protein: formatMacroGrams(food.per100g.proteinG),
                basis: (chunks) => (
                  <span data-basis-nowrap="" className="whitespace-nowrap">
                    {chunks}
                  </span>
                ),
              })}
            </KindLine>
          )}
        </span>
        <span data-food-row-marks="" className="flex shrink-0 flex-col items-end gap-1 pt-0.5">
          <span
            data-star-slot=""
            className={`relative size-5 text-accent${mark && food.isFavourite ? "" : " invisible"}`}
          >
            {mark && food.isFavourite && (
              <>
                <Icon name="star" filled className={`size-5${busy ? " opacity-0" : ""}`} />
                <span className="sr-only">{t("favourite")}</span>
              </>
            )}
            {busy && <span aria-hidden="true" data-row-busy="" className={`visible absolute inset-0 ${busyRing}`} />}
          </span>
        </span>
      </button>
      {star !== undefined && (
        <RowStar
          on={food.isFavourite}
          name={food.name}
          held={star.held}
          onToggle={star.onToggle}
          place={rowStarPlaceTop20}
        />
      )}
      {trailing}
    </li>
  );
}
