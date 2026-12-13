"use client";

import { cachedIn, useViewStar, type ViewStar } from "@/components/items/useViewStar";
import { useRecipeFavourite } from "@/components/recipes/useRecipeFavourite";
import { recipesQuery } from "@/lib/queryOptions";
import type { RecipeSummary } from "@hovimestari/types";
import { useQueries } from "@tanstack/react-query";

// ---------------------------------------------------------------------------
// useRecipeViewStar: the favourite star in the log sheet's recipe view, by
// the rule every view's star follows (components/items/useViewStar.ts). A
// recipe's cached mark is the one either recipe list holds. Its marks are the
// ones a recipe's row and page send (`useRecipeFavourite`).
// ---------------------------------------------------------------------------

export type RecipeViewStar = ViewStar<RecipeSummary>;

export function useRecipeViewStar(
  /** The recipe on show, or null while none is. */
  id: string | null,
  callbacks: { onFailure: (line: string) => void; onGone: (id: string) => void },
): RecipeViewStar {
  const press = useRecipeFavourite();
  // Subscribed for their data, never fetched from here: the lists fetch themselves.
  const lists = useQueries({
    queries: [false, true].map((archived) => ({ ...recipesQuery(archived), enabled: false })),
  });
  return useViewStar(id, {
    press,
    cached: (id) =>
      cachedIn(
        lists.map((list) => list.data?.recipes),
        id,
      ),
    favouriteOf: (recipe) => recipe.favourite,
    ...callbacks,
  });
}
