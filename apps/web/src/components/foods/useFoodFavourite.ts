"use client";

import { useFavouriteMarks, type FavouriteKind, type FavouritePress } from "@/components/items/useFavouriteMarks";
import { setFavourite } from "@/lib/api/foods";
import { favouriteRowOf, putFavourite } from "@/lib/foodCache";
import { afterFavourite, afterFoodGone } from "@/lib/invalidation";
import { queryKeys } from "@/lib/queryKeys";
import type { FoodSummary } from "@hovimestari/types";

// ---------------------------------------------------------------------------
// useFoodFavourite: a food's favourite star, pressed from its row or its
// view. The rules are every favourite's (components/items/useFavouriteMarks.ts).
// What is a food's own:
//
// - The star turns in the food's detail, every cached list of foods, the
//   recent items and the favourites list (`putFavourite`), after the food and
//   recent reads out are cancelled.
// - A run keeps the food's place in the favourites from before its first
//   mark, so a failure puts the food back where it was. Favourites marked or
//   unmarked since may have moved that place, so the order is right only
//   after the next read of the list.
// - A failure that puts a mark back turns the star back in place, as a mark
//   that lands does: an open list keeps its order, and a row the favourites
//   list showed stays there unstarred until the next open (the Favourites
//   list's `left={unstarred}` in `FoodSearchView.tsx`). The next open shows
//   the server's order.
//   The searches, own foods, recently scanned and recent items it wrote into
//   are marked stale, to read the server's state the next time one shows.
// - Once the last mark of any food has settled, the details of the foods
//   marked and the favourites list are read again (`afterFavourite`).
// - A food found gone leaves every list (`afterFoodGone`).
// ---------------------------------------------------------------------------

type FavouriteRow = ReturnType<typeof favouriteRowOf>;

const FOOD_MARKS: FavouriteKind<FoodSummary, FavouriteRow> = {
  key: "foodFavourite",
  favouriteOf: (food) => food.isFavourite,
  send: setFavourite,
  put: async (client, food, favourite) => {
    // A read still out would land with the old star over the flip.
    await Promise.all([
      client.cancelQueries({ queryKey: queryKeys.foods() }),
      client.cancelQueries({ queryKey: queryKeys.recents() }),
    ]);
    putFavourite(client, food, favourite);
  },
  keep: favouriteRowOf,
  putBack: (client, food, favourite, kept) => {
    putFavourite(client, food, favourite, kept);
    void client.invalidateQueries({ queryKey: queryKeys.foodSearches(), refetchType: "none" });
    void client.invalidateQueries({ queryKey: queryKeys.foodOwn(), refetchType: "none" });
    void client.invalidateQueries({ queryKey: queryKeys.foodScanned(), refetchType: "none" });
    void client.invalidateQueries({ queryKey: queryKeys.recents(), refetchType: "none" });
  },
  goneCode: "food_not_found",
  gone: afterFoodGone,
  afterLast: afterFavourite,
};

export function useFoodFavourite(): (food: FoodSummary) => FavouritePress {
  return useFavouriteMarks(FOOD_MARKS);
}
