"use client";

import { listLine, listLineFrame, rowList, sectionTitle } from "@/components/ui/styles";
import type { FoodSummary } from "@hovimestari/types";
import { useId, type ReactElement, type ReactNode } from "react";
import { FoodRow, type FoodRowProps } from "./FoodRow";

// ---------------------------------------------------------------------------
// FoodListSection: one titled list of food rows, as the Library's Foods
// segment shows them, at rest (My foods, Recently scanned) and in its search
// (My foods, Other matches). A heading, then the rows, or one line that says
// the list is empty. While the host has no rows to show yet, the section keeps
// one line's room under its heading, holding what the host puts there.
//
// What a row carries beyond its food comes from the host (`rowExtras`), so a
// host adds its own controls to every row without this section knowing them.
// ---------------------------------------------------------------------------

/** What a host adds to each row: a control beside it, a line in place of its figures, a description. */
export type FoodRowExtras = (food: FoodSummary) => Omit<FoodRowProps, "food" | "onOpen">;

export interface FoodListSectionProps {
  title: ReactNode;
  /** The list's name, so focus can find a row opened from it again. */
  list: string;
  /** The rows, or undefined while the host has none to show yet. */
  foods: readonly FoodSummary[] | undefined;
  /** Said when the list has no row. */
  empty: ReactNode;
  /** What the held line's room holds while `foods` is undefined, such as why the list cannot be read. */
  pending?: ReactNode;
  /** The list's next answer is loading: the rows stay and say so to assistive tech. */
  busy?: true;
  onOpen: (food: FoodSummary, opener: HTMLElement) => void;
  rowExtras?: FoodRowExtras;
}

export function FoodListSection({
  title,
  list,
  foods,
  empty,
  pending,
  busy,
  onOpen,
  rowExtras,
}: FoodListSectionProps): ReactElement {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={`${sectionTitle} mb-1`}>
        {title}
      </h2>
      {foods === undefined ? (
        <div className={listLineFrame}>{pending}</div>
      ) : foods.length === 0 ? (
        <p className={listLine} aria-busy={busy}>
          {empty}
        </p>
      ) : (
        <ul data-list={list} aria-busy={busy} className={rowList}>
          {foods.map((food) => (
            <FoodRow key={food.id} {...rowExtras?.(food)} food={food} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}
