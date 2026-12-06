"use client";

import type { GroceryWords } from "@/components/groceries/groceryFormat";
import { GroceryLineRow } from "@/components/groceries/GroceryLineRow";
import { rowList } from "@/components/ui/styles";
import type { GroceryAisle, GroceryLine, GroceryStore } from "@hovimestari/types";
import { useId, type ReactElement } from "react";

/** One aisle of the list: its name, then its lines as one list of rows that reaches the page's edges. */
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
      <h2 id={headingId} className="section-label">
        {words.t(`aisles.${aisle}`)}
      </h2>
      <ul className={`${rowList} mt-2 border-t border-rule`}>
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
