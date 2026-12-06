"use client";

import { KindLine, KindWord } from "@/components/items/KindMark";
import { listRow, rowMain, rowMainEdges } from "@/components/ui/styles";
import type { SavedMeal } from "@hovimestari/types";
import type { ReactElement, ReactNode } from "react";

// ---------------------------------------------------------------------------
// SavedMealRow: one saved meal in a list, a button that opens its meal view.
// Built like a food row: at least 56 px tall, the name wrapping rather than
// running out of the row, the meal's source under it, one muted line of
// `meta` after the saved meal's kind mark (components/items/KindMark.tsx):
// "Last 1 meal", or the meal's figures (`PerOneFiguresLine`), drawn as a
// recipe row draws a serving's,
// and a `trailing` control beside the button inside the same `<li>`,
// such as the "+" that logs it again. `description` says what a press does,
// for assistive tech.
// ---------------------------------------------------------------------------

/** The attribute a meal row's button carries, so focus can find it again after the meal view closes. */
export const MEAL_ROW_ATTRIBUTE = "data-meal-row";

export interface SavedMealRowProps {
  meal: SavedMeal;
  onOpen: (meal: SavedMeal, opener: HTMLElement) => void;
  /** The muted line under the name, after the kind mark: "Last 1 meal", or the figures of one meal. Plain text, or a line that sets no margin of its own: the kind line gives it its type and place. */
  meta: ReactNode;
  /** A control beside the row's button, such as "+". It is the row's last control: it carries `rowEdgeEnd`, and pads its start by the room between it and the row's button, so no strip between the two presses nothing. */
  trailing?: ReactNode;
  /** What a press does, such as "Opens it to edit.", read after the row's name. */
  description?: string;
}

export function SavedMealRow({ meal, onOpen, meta, trailing, description }: SavedMealRowProps): ReactElement {
  return (
    <li className={`${listRow} items-center border-b border-rule last:border-b-0`}>
      <button
        type="button"
        {...{ [MEAL_ROW_ATTRIBUTE]: meal.id }}
        data-row-main=""
        aria-description={description}
        onClick={(e) => onOpen(meal, e.currentTarget)}
        className={`${rowMain} ${rowMainEdges(trailing !== undefined)} flex min-h-14 min-w-0 flex-1 flex-col items-start py-3 text-left`}
      >
        <span className="block text-base font-medium break-words text-ink">{meal.name}</span>
        <KindWord kind="meal" />
        {meal.source !== null && <span className="mt-0.5 block text-sm break-words text-ink-muted">{meal.source}</span>}
        <KindLine kind="meal" className="mt-1 w-full text-sm text-ink-muted" textClassName="break-words">
          {meta}
        </KindLine>
      </button>
      {trailing}
    </li>
  );
}
