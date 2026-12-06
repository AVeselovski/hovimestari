"use client";

import { chip, chipOff, pageChipRow } from "@/components/ui/styles";
import type { GroceryRecipe } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

/**
 * The recipes on the list with their batch counts, as a row of chips that
 * scrolls sideways through the page's gutter. Any chip opens the recipes
 * sheet. A chip is not a choice, so none is ever chosen.
 */
export function RecipeChips({
  recipes,
  onOpen,
}: {
  recipes: readonly GroceryRecipe[];
  onOpen: (opener: HTMLElement) => void;
}): ReactElement {
  const t = useTranslations("groceries.head");
  return (
    <div data-recipe-chips="" className={pageChipRow}>
      {recipes.map((r) => (
        <button
          key={r.recipe.id}
          type="button"
          aria-haspopup="dialog"
          onClick={(e) => onOpen(e.currentTarget)}
          className={`${chip} ${chipOff}`}
        >
          {t("chip", { name: r.recipe.name, batches: r.batches })}
        </button>
      ))}
    </div>
  );
}
