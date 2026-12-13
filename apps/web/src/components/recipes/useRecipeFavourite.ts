"use client";

import { useFavouriteMarks, type FavouriteKind, type FavouritePress } from "@/components/items/useFavouriteMarks";
import { releaseHeldLists } from "@/components/log/heldList";
import { setRecipeFavourite } from "@/lib/api/recipes";
import { afterRecipeFavourite, afterRecipeGone } from "@/lib/invalidation";
import { queryKeys } from "@/lib/queryKeys";
import { putRecipeFavourite } from "@/lib/recipeCache";
import type { RecipeSummary } from "@hovimestari/types";

// ---------------------------------------------------------------------------
// useRecipeFavourite: a recipe's favourite star, pressed from its row or its
// page. The rules are every favourite's (components/items/useFavouriteMarks.ts).
// What is a recipe's own:
//
// - The star turns in the recipe's page, both lists and the recent items
//   (`putRecipeFavourite`), after the recipe reads out are cancelled.
// - A failure that puts a mark back also lets every held list show its data
//   (`releaseHeldLists`), since the log sheet's Recipes list puts favourites
//   first and its recipe view has a star.
// - Once the last mark of any recipe has settled, both lists and the pages
//   of the recipes marked are read again (`afterRecipeFavourite`).
// - A recipe found gone leaves every list (`afterRecipeGone`), and its page
//   is never read again.
// ---------------------------------------------------------------------------

const RECIPE_MARKS: FavouriteKind<RecipeSummary> = {
  key: "recipeFavourite",
  favouriteOf: (recipe) => recipe.favourite,
  send: setRecipeFavourite,
  put: async (client, recipe, favourite) => {
    // A read already out would answer the old mark over the new one.
    await client.cancelQueries({ queryKey: queryKeys.recipes() });
    putRecipeFavourite(client, recipe.id, favourite);
  },
  putBack: (client, recipe, favourite) => {
    putRecipeFavourite(client, recipe.id, favourite);
    releaseHeldLists(client);
  },
  goneCode: "recipe_not_found",
  gone: afterRecipeGone,
  afterLast: afterRecipeFavourite,
};

export function useRecipeFavourite(): (recipe: RecipeSummary) => FavouritePress {
  return useFavouriteMarks(RECIPE_MARKS);
}
