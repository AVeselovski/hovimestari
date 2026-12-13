import { z } from "zod";
import { IsoDateSchema } from "./dates.js";
import { DayGapSchema } from "./dayGap.js";
import { DayReadingSchema, daysBetween, type DayReading } from "./days.js";
import { EntryCountSchema, FoodAmountSchema, MAX_ENTRY_GRAMS, MAX_FIGURE_G, MAX_FIGURE_KCAL } from "./entries.js";
import { entryFigures, FiguresSchema, gramsForPortion, positionOf, scaled, totalOf } from "./figures.js";
import { FavouriteFoodSchema, FINELI_PORTION_UNITS, type FavouriteFood, type Portion } from "./foods.js";
import { byNameThenId } from "./listFilter.js";
import { ListLeftOutSchema, NOTHING_LEFT_OUT, type ListLeftOut } from "./listLeftOut.js";
import { RecipeSummarySchema, type RecipeSummary } from "./recipes.js";
import { SavedMealSchema, type SavedMeal } from "./savedMeals.js";
import type { TargetRanges } from "./targets.js";

// ---------------------------------------------------------------------------
// The gap's ranked list: the person's own recipes, saved meals and the
// favourite foods they have eaten, each at the amount they had last time,
// ranked by one fixed rule. The server answers through `rankCandidates`, so
// the order is computed in one place.
//
// This file imports days.ts, dayGap.ts and listLeftOut.ts. None imports it back.
// ---------------------------------------------------------------------------

/** How many fitting suggestions a list answers by default, and at most. The items past the bound get as many again. */
export const DEFAULT_SUGGESTIONS_LIMIT = 20;
export const MAX_SUGGESTIONS_LIMIT = 50;
/** How far from the day, in days either way, a use still counts for recency. */
export const USE_WINDOW_DAYS = 56;

const FoodAddSchema = z.object({ kind: z.literal("food"), foodId: z.uuid(), amount: FoodAmountSchema });
const MealAddSchema = z.object({ kind: z.literal("saved_meal"), savedMealId: z.uuid(), count: EntryCountSchema });
const RecipeAddSchema = z.object({ kind: z.literal("recipe"), recipeId: z.uuid(), servings: EntryCountSchema });

/** The fields of an add, as POST /entries and the log tools take them. */
export const SuggestionAddSchema = z.discriminatedUnion("kind", [FoodAddSchema, MealAddSchema, RecipeAddSchema]);

/**
 * A food's proposed amount as the add will store it: its grams, and the
 * portion it is a count of, at the portion's grams now. `portion` is null
 * when the amount is in grams.
 */
export const GapFoodAmountSchema = z.object({
  grams: z.number(),
  portion: z
    .object({
      id: z.uuid(),
      unit: z.enum(FINELI_PORTION_UNITS).nullable(),
      name: z.string().nullable(),
      count: z.number(),
    })
    .nullable(),
});

/** The item at its proposed amount: entryFigures on its basis now, the figures the entry will store. */
const figures = { figures: FiguresSchema };

const ranked = {
  /** The day's planned reading with this item added: totalOf of the two, placed by positionOf. */
  after: DayReadingSchema,
  /** after's kcal is at the upper bound or under it. */
  fits: z.boolean(),
  /** The nearest date, before or after, within 56 days, that holds this item. Null when no date does. */
  nearestUse: IsoDateSchema.nullable(),
};

const recipeItem = { kind: z.literal("recipe"), recipe: RecipeSummarySchema, add: RecipeAddSchema, ...figures };
const mealItem = { kind: z.literal("saved_meal"), meal: SavedMealSchema, add: MealAddSchema, ...figures };
const foodItem = {
  kind: z.literal("food"),
  food: FavouriteFoodSchema,
  amount: GapFoodAmountSchema,
  add: FoodAddSchema,
  ...figures,
};

/** A library item with its proposed amount. */
export const GapItemSchema = z.discriminatedUnion("kind", [
  z.object(recipeItem),
  z.object(mealItem),
  z.object(foodItem),
]);

/** A library item with its proposed amount, ranked against one day. */
export const SuggestionSchema = z.discriminatedUnion("kind", [
  z.object({ ...recipeItem, ...ranked }),
  z.object({ ...mealItem, ...ranked }),
  z.object({ ...foodItem, ...ranked }),
]);

/** `GET /days/:date/suggestions`. */
export const SuggestionListSchema = z.object({
  date: IsoDateSchema,
  gap: DayGapSchema.nullable(),
  /** The fitting items, at most `limit`, then with includeOver the items past the bound, at most `limit` more. */
  suggestions: z.array(SuggestionSchema),
  /** How many candidates go past the upper bound, whether includeOver is set or not. */
  overCount: z.number().int(),
  /** What the person leaves out of the list. An answer from a server without it reads as nothing left out. */
  leftOut: ListLeftOutSchema.default(NOTHING_LEFT_OUT),
  /** How many items of the library the choice took out before ranking. */
  leftOutCount: z.number().int().default(0),
});

/** The query of `GET /days/:date/suggestions`. */
export const SuggestionsQuerySchema = z.object({
  includeOver: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  limit: z.coerce.number().int().min(1).max(MAX_SUGGESTIONS_LIMIT).default(DEFAULT_SUGGESTIONS_LIMIT),
});

export type SuggestionAdd = z.infer<typeof SuggestionAddSchema>;
export type GapFoodAmount = z.infer<typeof GapFoodAmountSchema>;
export type GapItem = z.infer<typeof GapItemSchema>;
export type Suggestion = z.infer<typeof SuggestionSchema>;
export type SuggestionList = z.infer<typeof SuggestionListSchema>;
export type SuggestionsQuery = z.infer<typeof SuggestionsQuerySchema>;

/** A library item by kind and id. */
export interface GapItemRef {
  kind: GapItem["kind"];
  id: string;
}

/** A date that holds an item: an entry of it, planned or eaten. */
export interface ItemUse extends GapItemRef {
  date: string;
}

// --- The candidates -------------------------------------------------------

/**
 * A recipe at the servings the person last ate, or one serving. Null when one
 * serving is past what an entry holds, 10000 kcal or 1000 g of a macro,
 * since an add of it is refused.
 */
export function recipeGapItem(recipe: RecipeSummary): GapItem | null {
  const { energyKcal, proteinG, carbsG, fatG } = recipe.basis;
  if (energyKcal > MAX_FIGURE_KCAL || Math.max(proteinG, carbsG, fatG) > MAX_FIGURE_G) return null;
  const servings = recipe.lastServings ?? 1;
  return {
    kind: "recipe",
    recipe,
    add: { kind: "recipe", recipeId: recipe.id, servings },
    figures: entryFigures(recipe.basis, { per: "serving", count: servings }),
  };
}

/** A saved meal at the count the person last ate, or one meal. */
export function mealGapItem(meal: SavedMeal): GapItem {
  const count = meal.lastCount ?? 1;
  return {
    kind: "saved_meal",
    meal,
    add: { kind: "saved_meal", savedMealId: meal.id, count },
    figures: entryFigures(meal.figures, { per: "meal", count }),
  };
}

/**
 * A favourite food at the amount the person last ate: the portion count when
 * `portion`, that portion as it is now, is given, weighed at its grams now.
 * Otherwise the grams. Null for a food never eaten, which has no amount of
 * the person's, and for a count that no longer weighs what an entry holds.
 */
export function foodGapItem(
  food: FavouriteFood,
  portion: Pick<Portion, "id" | "unit" | "name" | "grams"> | null,
): GapItem | null {
  const last = food.lastAmount;
  if (last === null) return null;
  const counted = last.portion !== null && portion !== null && last.portion.id === portion.id ? last.portion : null;
  const grams = counted ? gramsForPortion(counted.count, portion!.grams) : last.grams;
  if (grams <= 0 || grams > MAX_ENTRY_GRAMS) return null;
  return {
    kind: "food",
    food,
    amount: {
      grams,
      portion: counted ? { id: portion!.id, unit: portion!.unit, name: portion!.name, count: counted.count } : null,
    },
    add: {
      kind: "food",
      foodId: food.id,
      amount: counted ? { portionId: portion!.id, count: counted.count } : { grams },
    },
    figures: entryFigures(food.per100g, { per: "100g", grams }),
  };
}

/** The item's kind and id. */
export function refOf(item: GapItem): GapItemRef {
  switch (item.kind) {
    case "recipe":
      return { kind: "recipe", id: item.recipe.id };
    case "saved_meal":
      return { kind: "saved_meal", id: item.meal.id };
    case "food":
      return { kind: "food", id: item.food.id };
  }
}

// --- What the person leaves out ---------------------------------------------

/**
 * The source an item is left out by: a saved meal's own source, or null. A
 * food's `source` is the catalogue it comes from (fineli, off, own), never this.
 */
export const itemSource = (item: GapItem): string | null => (item.kind === "saved_meal" ? item.meal.source : null);

/**
 * The items `leftOut` keeps, in their order, and how many it took out. An
 * item is left out when its kind is, or when its source is, compared exactly.
 */
export function withoutLeftOut(
  items: readonly GapItem[],
  leftOut: ListLeftOut,
): { kept: GapItem[]; leftOutCount: number } {
  const kinds = new Set<string>(leftOut.kinds);
  const sources = new Set(leftOut.sources);
  const kept = items.filter((item) => {
    const source = itemSource(item);
    return !kinds.has(item.kind) && (source === null || !sources.has(source));
  });
  return { kept, leftOutCount: items.length - kept.length };
}

/** The name of a library item, whatever its kind. */
export const itemName = (item: GapItem): string =>
  item.kind === "recipe" ? item.recipe.name : item.kind === "saved_meal" ? item.meal.name : item.food.name;

/** An item by kind and id, one key whatever the id's case: `recipe:…`, `saved_meal:…` or `food:…`. */
export const refKey = (ref: GapItemRef): string => `${ref.kind}:${ref.id.toLowerCase()}`;

// --- The rule -------------------------------------------------------------

export interface RankInput {
  date: string;
  /** The day's planned reading. */
  planned: DayReading;
  /** The targets in force on the date. */
  targets: TargetRanges;
  candidates: readonly GapItem[];
  /** The dates that hold each item. Uses more than USE_WINDOW_DAYS away count for nothing. */
  uses: readonly ItemUse[];
  /** Items not to list. */
  exclude?: readonly GapItemRef[];
  /** List the items past the upper bound too, after the fitting ones. */
  includeOver: boolean;
  /** At most this many fitting items, and with includeOver at most this many more past the bound. */
  limit: number;
}

/** How much of `need` an item's `value` covers, in quarters from 0 to 4, both in tenths. 4 when there is no need. */
const quarters = (value: number, need: number): number =>
  need === 0 ? 4 : Math.floor((4 * Math.min(Math.max(value, 0), need)) / need);

interface Ranked {
  suggestion: Suggestion;
  band: number;
  /** Days to the nearest use, Infinity with none in the window. */
  away: number;
  calorieBand: number;
  /** Tenths of a kcal past the upper bound, 0 when it fits. */
  past: number;
  name: string;
  id: string;
}

/** The order of the rule: the higher band, then the furthest use, then the higher calorie band, then the name and id. */
const byRule = (a: Ranked, b: Ranked): number =>
  b.band - a.band ||
  (a.away === b.away ? 0 : a.away < b.away ? 1 : -1) ||
  b.calorieBand - a.calorieBand ||
  byNameThenId(a, b);

/**
 * The nearest use of each item within the window around `date`, as days
 * away and the date. Of two uses as far away, the earlier date.
 */
function nearestUses(date: string, uses: readonly ItemUse[]): Map<string, { away: number; date: string }> {
  const nearest = new Map<string, { away: number; date: string }>();
  for (const use of uses) {
    const away = Math.abs(daysBetween(date, use.date));
    if (away > USE_WINDOW_DAYS) continue;
    const key = refKey(use);
    const known = nearest.get(key);
    if (!known || away < known.away || (away === known.away && use.date < known.date)) {
      nearest.set(key, { away, date: use.date });
    }
  }
  return nearest;
}

/**
 * The rule. An item fits when the day's planned kcal with it added is at the
 * upper bound or under it. The open need is the protein to the floor while
 * there is any, else the calories to the lower bound. Fitting items come
 * first, ordered by how much of the need each covers in quarters (higher
 * first), then by the nearest use either side of the date (furthest first,
 * none in 56 days before all), then by quarters of the calories to the lower
 * bound covered (higher first), then by name and id. With `includeOver`, the
 * items past the bound follow, the least past first, then by the same steps.
 * Items of 0 kcal and 0 g protein, and items in `exclude`, are left out. All
 * comparisons are in integer tenths, as in positionOf.
 */
export function rankCandidates(input: RankInput): { suggestions: Suggestion[]; overCount: number } {
  const { planned, targets } = input;
  const energy = scaled(planned.figures.energyKcal, 1);
  const protein = scaled(planned.figures.proteinG, 1);
  const upper = scaled(targets.energyKcal.upper, 1);
  const proteinNeed = Math.max(0, scaled(targets.proteinG.lower, 1) - protein);
  const energyNeed = Math.max(0, scaled(targets.energyKcal.lower, 1) - energy);
  const excluded = new Set((input.exclude ?? []).map(refKey));
  const nearest = nearestUses(input.date, input.uses);

  const fitting: Ranked[] = [];
  const over: Ranked[] = [];
  for (const item of input.candidates) {
    const ref = refOf(item);
    const itemEnergy = scaled(item.figures.energyKcal, 1);
    const itemProtein = scaled(item.figures.proteinG, 1);
    if (excluded.has(refKey(ref)) || (itemEnergy === 0 && itemProtein === 0)) continue;
    const total = totalOf([planned.figures, item.figures]);
    const use = nearest.get(refKey(ref)) ?? null;
    const fits = energy + itemEnergy <= upper;
    const entry: Ranked = {
      suggestion: {
        ...item,
        after: {
          figures: total,
          energy: positionOf(total.energyKcal, targets.energyKcal),
          protein: positionOf(total.proteinG, targets.proteinG),
          includesEstimate: planned.includesEstimate,
        },
        fits,
        nearestUse: use?.date ?? null,
      },
      band: proteinNeed > 0 ? quarters(itemProtein, proteinNeed) : quarters(itemEnergy, energyNeed),
      away: use?.away ?? Infinity,
      calorieBand: quarters(itemEnergy, energyNeed),
      past: Math.max(0, energy + itemEnergy - upper),
      name: itemName(item),
      id: ref.id,
    };
    (fits ? fitting : over).push(entry);
  }

  fitting.sort(byRule);
  over.sort((a, b) => a.past - b.past || byRule(a, b));
  const listed = [...fitting.slice(0, input.limit), ...(input.includeOver ? over.slice(0, input.limit) : [])];
  return { suggestions: listed.map((r) => r.suggestion), overCount: over.length };
}
