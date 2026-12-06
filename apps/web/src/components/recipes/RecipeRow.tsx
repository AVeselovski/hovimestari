"use client";

import { PerOneFiguresLine } from "@/components/figures/PerOneFiguresLine";
import { Icon } from "@/components/Icon";
import { KindLine, KindWord } from "@/components/items/KindMark";
import { RowStar, STAR_PLACE_CENTRED_24 } from "@/components/items/RowStar";
import { listRow, rowEdges, rowMain } from "@/components/ui/styles";
import { isPlainPress, markOpenedInApp } from "@/lib/recipeNav";
import type { RecipeSummary } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactElement } from "react";
import { useRecipeMeta } from "./useRecipeMeta";

// ---------------------------------------------------------------------------
// RecipeRow: one recipe in the Library's list, a link to its page, at
// least 56 pixels tall. Its name, two lines at most, then "Serves 2 · 25 min"
// after the recipe's kind mark (components/items/KindMark.tsx), then one serving's calories and protein, each figure after its dot in the
// macro's hue, in the monospaced face. The figures keep one line at every
// width, so rows with one-line names are all one height.
// Read aloud it always does (`PerOneFiguresLine`). While the list is in the
// order of the latest day, a third line says that day, "On a day Sat 21 Nov",
// or "Not on a day yet". A favourite's star sits at the end, and every row
// keeps that place, so the names of a list line up. A row given `star` has a
// star control there instead (components/items/RowStar.tsx), which marks or
// clears the favourite without opening the recipe. It lies over the place
// the link keeps, so the row's text has the same width with it and without.
//
// A plain press tells the list (`onLeave`), which keeps its place for the way
// back (lib/recipeNav.ts). A press that opens the recipe elsewhere, in a new
// tab or window, keeps nothing, since this list stays where it is.
// ---------------------------------------------------------------------------

/** The attribute a recipe row's link carries, so focus can find it again. */
export const RECIPE_ROW_ATTRIBUTE = "data-recipe-row";

export interface RecipeRowProps {
  recipe: RecipeSummary;
  /** A plain press is leaving for the recipe's page. */
  onLeave: (recipeId: string) => void;
  /** A third line, under the figures: the latest day the recipe is on, while the list is in that order. */
  lastOn?: string;
  /** The row's own star control: a press marks or clears the favourite. Without it the star is a mark. */
  star?: { held: boolean; onToggle: () => void };
}

/** The place at the end of the link the star keeps on every row, drawn or not. */
const starSlot = "flex size-6 shrink-0 items-center justify-center text-accent";

export function RecipeRow({ recipe, onLeave, lastOn, star }: RecipeRowProps): ReactElement {
  const t = useTranslations("recipes.list");
  const meta = useRecipeMeta();
  return (
    <li className={`${listRow} border-b border-rule last:border-b-0`}>
      <Link
        href={`/recipes/${recipe.id}`}
        onClick={(e) => {
          if (!isPlainPress(e)) return;
          markOpenedInApp();
          onLeave(recipe.id);
        }}
        {...{ [RECIPE_ROW_ATTRIBUTE]: recipe.id }}
        data-row-main=""
        className={`${rowMain} ${rowEdges} flex min-h-14 flex-1 items-center gap-3 py-3`}
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-base font-medium break-words text-ink">{recipe.name}</span>
          <KindWord kind="recipe" />
          <KindLine kind="recipe" className="mt-0.5 text-sm text-ink-muted">
            {meta.serves(recipe)}
          </KindLine>
          <PerOneFiguresLine figures={recipe.perServing} per="serving" className="mt-1" />
          {lastOn !== undefined && (
            <span data-recipe-last-on="" className="mt-1 block text-sm text-ink-muted">
              {lastOn}
            </span>
          )}
        </span>
        <span data-star-slot="" className={starSlot}>
          {star === undefined && recipe.favourite && (
            <>
              <Icon name="star" filled className="size-5" />
              <span className="sr-only">{t("favourite")}</span>
            </>
          )}
        </span>
      </Link>
      {star !== undefined && (
        <RowStar
          on={recipe.favourite}
          name={recipe.name}
          held={star.held}
          onToggle={star.onToggle}
          place={STAR_PLACE_CENTRED_24}
        />
      )}
    </li>
  );
}
