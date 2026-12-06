"use client";

import { BottomSheet, SheetDescription } from "@/components/ui/BottomSheet";
import { listRow, rowEdges, rowList } from "@/components/ui/styles";
import type { GroceryRecipe } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

/**
 * The recipes on the list: each with the servings planned on the list's days
 * and the whole batches that buy for them, and the count the person set
 * before the plan changed, when there is one. It reads only: the counts are
 * the list's own.
 */
export function RecipesSheet({
  open,
  onClose,
  returnFocusTo,
  recipes,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusTo: HTMLElement | null;
  recipes: readonly GroceryRecipe[];
}): ReactElement {
  const t = useTranslations("groceries");
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t("recipes.title")}
      returnFocusTo={returnFocusTo}
      panelClassName="md:max-w-md"
    >
      <SheetDescription className="text-base text-ink-muted">{t("recipes.note")}</SheetDescription>
      <ul className={`${rowList} mt-4 border-t border-rule`}>
        {recipes.map((r) => (
          <li
            key={r.recipe.id}
            data-grocery-recipe={r.recipe.id}
            className={`${listRow} ${rowEdges} border-b border-rule`}
          >
            <div className="min-w-0 flex-1 py-3">
              <p className="text-base font-semibold break-words text-ink">{r.recipe.name}</p>
              <p className="text-sm text-ink-muted">
                {t("recipes.line", { planned: r.planned, batches: r.batches, buys: r.buys })}
              </p>
              {r.setBefore !== null && (
                <p className="text-sm text-ink-muted">{t("recipes.setBefore", { count: r.setBefore })}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-ink-muted">{t("recipes.footnote")}</p>
    </BottomSheet>
  );
}
