import { z } from "zod";
import { scaled } from "./figures.js";
import type { MealFilter, MealSort, SavedMeal } from "./savedMeals.js";

// Finding things in the Library's lists: the pieces every list shares, and
// the saved meals' filter and sort. The meal filter's schema sits in
// savedMeals.ts beside the meal's limits. The web runs them on the device and the
// server runs them for GET /saved-meals and an assistant's list_saved_meals,
// so both find the same meals in the same order. One person's meals are a few
// hundred at most, read whole once.

/** Lower case with accents taken off: "Pähkinä" reads "pahkina". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fi");
}

/**
 * By name in Finnish order (å, ä and ö after z), then by id, so the order is
 * total. Ids compare by code unit, so no machine's locale can change the
 * order. The recipe sort, the meal sort and the gap's ranked list share it.
 */
export const byNameThenId = (a: { name: string; id: string }, b: { name: string; id: string }): number =>
  a.name.localeCompare(b.name, "fi") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The longest text a list's search takes, in characters. */
export const MAX_FILTER_QUERY_LENGTH = 100;

/** Bounds on protein and energy, as the figures are shown. Each is optional. */
export const FigureBoundsSchema = z.object({
  minProteinG: z.number().min(0).optional(),
  maxProteinG: z.number().min(0).optional(),
  minEnergyKcal: z.number().min(0).optional(),
  maxEnergyKcal: z.number().min(0).optional(),
});

/**
 * Whether `value`, as shown to one decimal, is at least `min` and at most
 * `max`. The figure is rounded, never the bound: "at least 22.34" leaves out
 * a figure shown as 22.3. Whole tenths over ten give the double a typed
 * number parses to, so 0.3 shown is 0.3 typed.
 */
function within(value: number, min: number | undefined, max: number | undefined): boolean {
  const shown = scaled(value, 1) / 10;
  if (min !== undefined && shown < min) return false;
  if (max !== undefined && shown > max) return false;
  return true;
}

/** Whether `figures`' protein and energy, as shown, are within `bounds`. */
export function withinBounds(
  figures: { proteinG: number; energyKcal: number },
  bounds: z.infer<typeof FigureBoundsSchema>,
): boolean {
  return (
    within(figures.proteinG, bounds.minProteinG, bounds.maxProteinG) &&
    within(figures.energyKcal, bounds.minEnergyKcal, bounds.maxEnergyKcal)
  );
}

/** The Foods tab's filter. Favourites only. */
export const FoodFilterSchema = z.object({ favourites: z.boolean().optional() });

export type FigureBounds = z.infer<typeof FigureBoundsSchema>;
export type FoodFilter = z.infer<typeof FoodFilterSchema>;

/**
 * The meals `filter` keeps: archived or active when `archived` is given,
 * every word of `q` part of the name or the source, from `source` alone when
 * one is given, favourites alone when asked, and the figures per meal within
 * the bounds as they are shown. A typed word folds case and accents. A source
 * is compared exactly, as a chip names it. The order is kept.
 */
export function filterMeals<M extends SavedMeal>(meals: readonly M[], filter: Omit<Partial<MealFilter>, "sort">): M[] {
  const words = fold(filter.q ?? "")
    .split(/\s+/)
    .filter(Boolean);
  return meals.filter((meal) => {
    if (filter.archived !== undefined && meal.archived !== filter.archived) return false;
    if (filter.source !== undefined && meal.source !== filter.source) return false;
    if (filter.favourites === true && meal.favourite !== true) return false;
    const text = fold(`${meal.name} ${meal.source ?? ""}`);
    if (!words.every((word) => text.includes(word))) return false;
    return withinBounds(meal.figures, filter);
  });
}

const MEAL_ORDERS: Record<MealSort, (a: SavedMeal, b: SavedMeal) => number> = {
  name: () => 0,
  // Most protein per meal first.
  protein: (a, b) => scaled(b.figures.proteinG, 1) - scaled(a.figures.proteinG, 1),
  // Fewest kcal per meal first.
  energy: (a, b) => scaled(a.figures.energyKcal, 1) - scaled(b.figures.energyKcal, 1),
};

/**
 * The meals in `sort` order, ties by name in Finnish order, then by id. A new
 * array. By name it is the device's order, by `localeCompare`. The server's
 * list by name keeps the database's order instead (`fi-x-icu`, then the id),
 * which can differ only for one name written in two Unicode forms.
 */
export function sortMeals<M extends SavedMeal>(meals: readonly M[], sort: MealSort): M[] {
  const order = MEAL_ORDERS[sort];
  return [...meals].sort((a, b) => order(a, b) || byNameThenId(a, b));
}
