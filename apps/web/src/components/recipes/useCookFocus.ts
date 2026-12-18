import { useLayoutEffect, useState } from "react";
import { INGREDIENT_ROW_ATTRIBUTE } from "./IngredientRows";

/**
 * Focus requests of the batch sheet, met once the change they follow is on
 * screen. A line left out or put back swaps its row's one control, so focus
 * follows it once the row has turned. A refused field takes focus once its
 * line is on screen. `id` is the sheet's id prefix: a field is found by the
 * end of its element id.
 */
export function useCookFocus(id: string): { focusRow: (row: string) => void; focus: (field: string) => void } {
  const [focusOn, setFocusOn] = useState<{ row?: string; field?: string; n: number } | null>(null);
  useLayoutEffect(() => {
    if (!focusOn) return;
    const target =
      focusOn.row !== undefined
        ? [...document.querySelectorAll<HTMLElement>(`[${INGREDIENT_ROW_ATTRIBUTE}]`)].find(
            (el) => el.getAttribute(INGREDIENT_ROW_ATTRIBUTE) === focusOn.row,
          )
        : document.getElementById(`${id}-${focusOn.field}`);
    target?.focus();
  }, [focusOn, id]);
  return {
    focusRow: (row) => setFocusOn((prev) => ({ row, n: (prev?.n ?? 0) + 1 })),
    focus: (field) => setFocusOn((prev) => ({ field, n: (prev?.n ?? 0) + 1 })),
  };
}
