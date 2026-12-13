"use client";

import type { GroceryWords } from "@/components/groceries/groceryFormat";
import { GroceryLineRow } from "@/components/groceries/GroceryLineRow";
import { rowList, rowsUnderStickyHeading, stickyListHeading } from "@/components/ui/styles";
import type { GroceryAisle, GroceryLine, GroceryStore } from "@hovimestari/types";
import { useId, type ReactElement } from "react";

/**
 * One aisle of the list: its name, then its lines as one list of rows that
 * reaches the page's edges. The name stays at the top of the page while the
 * aisle's lines scroll under it, and the aisle's end carries it away.
 */
export function AisleSection({
  aisle,
  lines,
  store,
  words,
  listId,
  onTick,
  onChange,
}: {
  aisle: GroceryAisle;
  lines: readonly GroceryLine[];
  store: GroceryStore;
  words: GroceryWords;
  listId: string | null;
  onTick: (line: GroceryLine, ticked: boolean) => void;
  onChange: (line: GroceryLine, opener: HTMLElement) => void;
}): ReactElement {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} data-aisle={aisle}>
      <h2 id={headingId} data-aisle-heading="" className={stickyListHeading}>
        {words.t(`aisles.${aisle}`)}
      </h2>
      <ul className={`${rowList} ${rowsUnderStickyHeading}`}>
        {lines.map((line) => (
          <GroceryLineRow
            key={line.key}
            line={line}
            listId={listId}
            store={store}
            words={words}
            onTick={onTick}
            onChange={onChange}
          />
        ))}
      </ul>
    </section>
  );
}
