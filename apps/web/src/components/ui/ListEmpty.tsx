"use client";

import { btnText } from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// ListEmpty: the one way out of a Library segment that nothing matches, on
// Recipes, Meals and Foods alike. Each list says its own line first ("No
// recipe matches.", "No food matches."), then this one text button sits
// centred in the column under them. It reads "Clear search" while only the
// search text is in force, and "Clear search and filters" while a chip or
// the filter sheet's order or bounds are too (`filtered`). It comes right
// after the last line, whose 12 px padding and the 20 px here put its 44 px
// target 32 px under that line's text, so it reads as the way out of the
// whole segment, not as part of the last list. Room under it keeps it apart
// from what follows, such as Archived recipes.
// ---------------------------------------------------------------------------

export interface ListEmptyProps {
  /** A chip, an order or a bound is in force besides the search text. */
  filtered: boolean;
  /** Lets go of the search text and, when `filtered`, of every chip, order and bound. */
  onClear: () => void;
}

export function ListEmpty({ filtered, onClear }: ListEmptyProps): ReactElement {
  const t = useTranslations("recipes.noMatch");
  return (
    <div data-list-empty="" className="mt-5 mb-4 flex justify-center">
      <button type="button" onClick={onClear} className={btnText}>
        {filtered ? t("clearAll") : t("clear")}
      </button>
    </div>
  );
}
