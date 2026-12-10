"use client";

import { useFavouriteMarks, type FavouriteKind, type FavouritePress } from "@/components/items/useFavouriteMarks";
import { setSavedMealFavourite } from "@/lib/api/savedMeals";
import { afterMealFavourite, afterSavedMealGone } from "@/lib/invalidation";
import { putMealFavourite } from "@/lib/mealCache";
import { queryKeys } from "@/lib/queryKeys";
import type { SavedMeal } from "@hovimestari/types";
import { releaseHeldLists } from "./heldList";

// ---------------------------------------------------------------------------
// useMealFavourite: a saved meal's favourite star, pressed from its row in
// the Library or its view in the log sheet. The rules are every favourite's
// (components/items/useFavouriteMarks.ts). What is a meal's own:
//
// - A meal is a favourite when its `favourite` is true. An answer from a
//   server that does not know the mark leaves the field out: not a favourite.
// - The star turns in both lists and the recent items (`putMealFavourite`),
//   after the saved meal and recent item reads out are cancelled.
// - A failure that puts a mark back also lets every held list show its data
//   (`releaseHeldLists`), since the log sheet's lists show meals.
// - Once the last mark of any meal has settled, both lists are read again
//   (`afterMealFavourite`).
// - A meal found gone leaves every list (`afterSavedMealGone`).
// ---------------------------------------------------------------------------

/** Whether the meal is a favourite. A meal from a server that does not send the mark is not one. */
export const isFavouriteMeal = (meal: SavedMeal): boolean => meal.favourite === true;

const MEAL_MARKS: FavouriteKind<SavedMeal> = {
  key: "mealFavourite",
  favouriteOf: isFavouriteMeal,
  send: setSavedMealFavourite,
  put: async (client, meal, favourite) => {
    // A read already out would answer the old mark over the new one.
    await Promise.all([
      client.cancelQueries({ queryKey: queryKeys.savedMeals() }),
      client.cancelQueries({ queryKey: queryKeys.recents() }),
    ]);
    putMealFavourite(client, meal.id, favourite);
  },
  putBack: (client, meal, favourite) => {
    putMealFavourite(client, meal.id, favourite);
    releaseHeldLists(client);
  },
  goneCode: "saved_meal_not_found",
  gone: afterSavedMealGone,
  afterLast: afterMealFavourite,
};

export function useMealFavourite(): (meal: SavedMeal) => FavouritePress {
  return useFavouriteMarks(MEAL_MARKS);
}
