import {
  addDays,
  foodGapItem,
  MAX_LIST_LIMIT,
  mealGapItem,
  rankCandidates,
  recipeGapItem,
  USE_WINDOW_DAYS,
  type FineliPortionUnit,
  type GapItem,
  type ItemUse,
  type Portion,
  type SuggestionList,
} from "@hovimestari/types";
import { and, between, eq, inArray, ne } from "drizzle-orm";
import { entries, foodPortions } from "../../db/schema/index.js";
import { portionVisibleTo } from "../foodScope.js";
import type { ReadContext } from "./context.js";
import { getDay } from "./days.js";
import { listFavouriteFoods } from "./foods.js";
import { listRecipes } from "./recipes.js";
import { listSavedMeals } from "./savedMeals.js";

// The gap's ranked list. The candidates are the person's own library as the
// log sheet reads it, each at its last amount. The rule that ranks them is
// rankCandidates in packages/types, so the server, the assistant's tool and
// the web's test fakes order them one way.

type PortionNow = Pick<Portion, "id" | "unit" | "name" | "grams"> & { foodId: string };

/** Each of `ids` the user may see, as it is now. A portion of another user's is never read. */
async function portionsNow(ctx: ReadContext, ids: string[]): Promise<Map<string, PortionNow>> {
  if (ids.length === 0) return new Map();
  const rows = await ctx.db
    .select({
      id: foodPortions.id,
      foodId: foodPortions.foodId,
      unit: foodPortions.fineliUnit,
      name: foodPortions.name,
      grams: foodPortions.grams,
    })
    .from(foodPortions)
    .where(and(inArray(foodPortions.id, ids), portionVisibleTo(ctx.userId)));
  return new Map(rows.map((r) => [r.id, { ...r, unit: r.unit as FineliPortionUnit | null }]));
}

/**
 * The person's library at its last amounts: active recipes and saved meals,
 * and the favourite foods they have eaten. The item builders leave out what
 * an add would refuse. A food's last portion count is weighed at the
 * portion's grams now.
 */
export async function candidatesOf(ctx: ReadContext): Promise<GapItem[]> {
  const [recipes, meals, favourites] = await Promise.all([
    listRecipes(ctx, { archived: false, sort: "name" }),
    listSavedMeals(ctx, { archived: false }),
    listFavouriteFoods(ctx, { limit: MAX_LIST_LIMIT }),
  ]);
  const portionIds = favourites.foods.flatMap((f) => (f.lastAmount?.portion?.id ? [f.lastAmount.portion.id] : []));
  const portions = await portionsNow(ctx, portionIds);
  const foods = favourites.foods.map((food) => {
    const portion = portions.get(food.lastAmount?.portion?.id ?? "");
    return foodGapItem(food, portion && portion.foodId === food.id ? portion : null);
  });
  const items = [...recipes.map(recipeGapItem), ...meals.map(mealGapItem), ...foods];
  return items.filter((item): item is GapItem => item !== null);
}

/**
 * Every date from `from` to `to` that holds a food, saved meal or recipe of
 * the user's, planned or eaten, once per item and date. An entry from a
 * batch is an entry of its recipe. Estimates are no item.
 */
export async function usesOf(ctx: ReadContext, from: string, to: string): Promise<ItemUse[]> {
  const rows = await ctx.db
    .selectDistinct({
      kind: entries.kind,
      foodId: entries.foodId,
      savedMealId: entries.savedMealId,
      recipeId: entries.recipeId,
      date: entries.date,
    })
    .from(entries)
    .where(and(eq(entries.userId, ctx.userId), between(entries.date, from, to), ne(entries.kind, "estimate")));
  return rows.flatMap((r): ItemUse[] => {
    const id = r.kind === "food" ? r.foodId : r.kind === "saved_meal" ? r.savedMealId : r.recipeId;
    return id === null || r.kind === "estimate" ? [] : [{ kind: r.kind, id, date: r.date }];
  });
}

/**
 * `GET /days/:date/suggestions` and `get_suggestions`: the day's gap and the
 * person's library ranked against it. A past day and a day without targets
 * have no gap, and get no suggestions.
 */
export async function getSuggestions(
  ctx: ReadContext,
  date: string,
  { includeOver, limit }: { includeOver: boolean; limit: number },
): Promise<SuggestionList> {
  const none: SuggestionList = { date, gap: null, suggestions: [], overCount: 0 };
  if (date < ctx.today) return none;
  const [day, candidates, uses] = await Promise.all([
    getDay(ctx, date),
    candidatesOf(ctx),
    usesOf(ctx, addDays(date, -USE_WINDOW_DAYS), addDays(date, USE_WINDOW_DAYS)),
  ]);
  if (day.gap === null || day.targets === null) return none;
  const ranked = rankCandidates({
    date,
    planned: day.withPlan,
    targets: day.targets,
    candidates,
    uses,
    includeOver,
    limit,
  });
  return { date, gap: day.gap, ...ranked };
}
