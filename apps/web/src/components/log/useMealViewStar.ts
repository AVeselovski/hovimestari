"use client";

import { cachedIn, useViewStar, type ViewStar } from "@/components/items/useViewStar";
import { savedMealsQuery } from "@/lib/queryOptions";
import type { SavedMeal } from "@hovimestari/types";
import { useQueries } from "@tanstack/react-query";
import { isFavouriteMeal, useMealFavourite } from "./useMealFavourite";

// ---------------------------------------------------------------------------
// useMealViewStar: the favourite star in the log sheet's meal view, by the
// rule every view's star follows (components/items/useViewStar.ts). A meal's
// cached mark is the one either saved meal list holds.
// ---------------------------------------------------------------------------

export type MealViewStar = ViewStar<SavedMeal>;

export function useMealViewStar(
  /** The meal on show, or null while none is. */
  id: string | null,
  callbacks: { onFailure: (line: string) => void; onGone: (id: string) => void },
): MealViewStar {
  const press = useMealFavourite();
  // Subscribed for their data, never fetched from here: the lists fetch themselves.
  const lists = useQueries({
    queries: [false, true].map((archived) => ({ ...savedMealsQuery(archived), enabled: false })),
  });
  return useViewStar(id, {
    press,
    cached: (id) =>
      cachedIn(
        lists.map((list) => list.data?.meals),
        id,
      ),
    favouriteOf: isFavouriteMeal,
    ...callbacks,
  });
}
