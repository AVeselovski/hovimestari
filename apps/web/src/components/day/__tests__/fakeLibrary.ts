import { addDays } from "@/lib/localDate";
import {
  foodGapItem,
  mealGapItem,
  recipeGapItem,
  USE_WINDOW_DAYS,
  type GapItem,
  type ItemUse,
} from "@hovimestari/types";
import type { FakeDays } from "./fakeDays";

// ---------------------------------------------------------------------------
// What the server ranks a `FakeDays`'s library with, for its list and its
// fill (apps/backend/src/services/reads/gap.ts): the candidates, and the
// dates that hold each item in a window around the days asked about.
// ---------------------------------------------------------------------------

/** The library the list and the fill rank: active recipes, active saved meals and favourite foods. */
export function candidatesOf(server: FakeDays): GapItem[] {
  return [
    ...server.recipeSummaries.filter((r) => !r.archived).flatMap((r) => recipeGapItem(r) ?? []),
    ...[...server.meals.values()].filter((m) => !m.archived).map((m) => mealGapItem(m)),
    ...server.favourites.flatMap((food) => {
      // The portion as it is now: its name and unit as last eaten, its weight from `portionGrams`.
      const last = food.lastAmount?.portion ?? null;
      const id = last?.id ?? null;
      const grams = id === null ? undefined : server.portionGrams.get(id);
      const portion =
        last === null || id === null || grams === undefined ? null : { id, unit: last.unit, name: last.name, grams };
      return foodGapItem(food, portion) ?? [];
    }),
  ];
}

/** The window of uses the server reads around `dates`: 56 days before the first to 56 days after the last. */
export function useWindow(dates: readonly string[]): [string, string] {
  const sorted = [...dates].sort();
  return [addDays(sorted[0]!, -USE_WINDOW_DAYS), addDays(sorted.at(-1)!, USE_WINDOW_DAYS)];
}

/** The dates from `from` to `to` that hold each item now. */
export function usesOf(server: FakeDays, [from, to]: [string, string]): ItemUse[] {
  return server.entries
    .filter((e) => from <= e.date && e.date <= to)
    .flatMap((e): ItemUse[] => {
      if (e.recipe) return [{ kind: "recipe", id: e.recipe.id, date: e.date }];
      if (e.savedMeal) return [{ kind: "saved_meal", id: e.savedMeal.id, date: e.date }];
      if (e.food) return [{ kind: "food", id: e.food.id, date: e.date }];
      return [];
    });
}
