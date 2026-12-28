import {
  foodGapItem,
  mealGapItem,
  recipeGapItem,
  type FavouriteFood,
  type Figures,
  type GapItem,
  type LastAmount,
  type Portion,
  type RecipeSummary,
  type SavedMeal,
  type TargetRanges,
} from "../../index.js";

// ---------------------------------------------------------------------------
// The replica library the gap's rule was measured on (design g): an invented
// person's 18 items, because the real library cannot be read from a test.
// 5 delivered meals, 8 recipes and 5 favourite foods, with targets of 1900 to
// 2200 kcal and a protein floor of 150 g. The figures are round on purpose,
// so a test's expected order can be worked out by hand.
// ---------------------------------------------------------------------------

export const LIBRARY_TARGETS: TargetRanges = {
  energyKcal: { lower: 1900, upper: 2200 },
  proteinG: { lower: 150, upper: 200 },
};

/** A well-formed v4 uuid ending in `n`, so ids sort by `n`. */
export const idOf = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const fig = (energyKcal: number, proteinG: number, carbsG = 0, fatG = 0): Figures => ({
  energyKcal,
  proteinG,
  carbsG,
  fatG,
});

export function recipe(
  n: number,
  name: string,
  perServing: Figures,
  extra: Partial<RecipeSummary> = {},
): RecipeSummary {
  return {
    id: idOf(n),
    name,
    servings: 4,
    timeMinutes: null,
    tags: [],
    favourite: false,
    archived: false,
    perServing,
    basis: perServing,
    lastPutOn: null,
    lastServings: 1,
    imageId: null,
    foodsGone: false,
    ...extra,
  };
}

export function meal(n: number, name: string, figures: Figures, extra: Partial<SavedMeal> = {}): SavedMeal {
  return {
    id: idOf(n),
    name,
    source: "Wolt",
    description: null,
    figures,
    archived: false,
    favourite: false,
    lastCount: 1,
    ...extra,
  };
}

export function food(n: number, name: string, per100g: Figures, lastAmount: LastAmount | null): FavouriteFood {
  return {
    id: idOf(n),
    source: "fineli",
    name,
    otherName: null,
    per100g,
    isFavourite: true,
    isOwn: false,
    retired: false,
    lastAmount,
  };
}

/** The egg's medium piece, 55 g, as it is now. */
export const EGG_PORTION: Pick<Portion, "id" | "unit" | "name" | "grams"> = {
  id: idOf(900),
  unit: "KPL_M",
  name: null,
  grams: 55,
};
/** The bar's own portion, 55 g, as it is now. */
export const BAR_PORTION: Pick<Portion, "id" | "unit" | "name" | "grams"> = {
  id: idOf(901),
  unit: null,
  name: "bar",
  grams: 55,
};

const grams = (g: number): LastAmount => ({ grams: g, portion: null });
const counted = (portion: Pick<Portion, "id" | "unit" | "name" | "grams">, count: number): LastAmount => ({
  grams: count * portion.grams,
  portion: { id: portion.id, unit: portion.unit, name: portion.name, count },
});

export const MEALS: SavedMeal[] = [
  meal(1, "Chicken bowl", fig(640, 48, 60, 20)),
  meal(2, "Salmon soup", fig(520, 32, 40, 25)),
  meal(3, "Poke bowl", fig(700, 38, 90, 20)),
  meal(4, "Burrito plate", fig(890, 41, 100, 35)),
  meal(5, "Protein salad", fig(430, 45, 20, 18)),
];

export const RECIPES: RecipeSummary[] = [
  recipe(11, "Chicken curry", fig(620, 48, 55, 22)),
  recipe(12, "Shakshuka", fig(410, 26, 20, 24)),
  recipe(13, "Lentil soup", fig(380, 22, 50, 8)),
  recipe(14, "Beef stew", fig(560, 44, 30, 28)),
  recipe(15, "Tofu stir fry", fig(470, 30, 45, 18)),
  recipe(16, "Salmon pasta", fig(690, 45, 70, 25)),
  recipe(17, "Turkey chili", fig(460, 39, 40, 14)),
  recipe(18, "Overnight oats", fig(350, 24, 45, 9)),
];

export const FAVOURITES: FavouriteFood[] = [
  food(21, "Rahka", fig(59.31, 10.5, 3.6, 0.2), grams(250)),
  food(22, "Egg", fig(140, 12.5, 0.4, 9.6), counted(EGG_PORTION, 2)),
  food(23, "Chicken fillet", fig(110, 23, 0, 2), grams(150)),
  food(24, "Protein bar", fig(380, 33, 30, 14), counted(BAR_PORTION, 1)),
  food(25, "Cottage cheese", fig(98, 12, 3, 4), grams(200)),
];

const PORTIONS_NOW: Record<string, Pick<Portion, "id" | "unit" | "name" | "grams">> = {
  [EGG_PORTION.id]: EGG_PORTION,
  [BAR_PORTION.id]: BAR_PORTION,
};

/** Every item of the library at its last amount, as the server's candidates read them. */
export const LIBRARY: GapItem[] = [
  ...RECIPES.map((r) => recipeGapItem(r)!),
  ...MEALS.map(mealGapItem),
  ...FAVOURITES.map((f) => foodGapItem(f, PORTIONS_NOW[f.lastAmount?.portion?.id ?? ""] ?? null)!),
];
