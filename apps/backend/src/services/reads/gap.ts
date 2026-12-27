import {
  addDays,
  addRef,
  fillOutcome,
  foodGapItem,
  gapItemAt,
  MAX_FILL_ALTERNATIVES,
  MAX_LIST_LIMIT,
  mealGapItem,
  proposeFill,
  rankCandidates,
  recipeGapItem,
  refOf,
  sameRef,
  spanOf,
  USE_WINDOW_DAYS,
  withoutLeftOut,
  type FillAlternatives,
  type FillAlternativesBody,
  type FillProposal,
  type FillProposeBody,
  type FineliPortionUnit,
  type GapItem,
  type ItemUse,
  type ListLeftOut,
  type Portion,
  type SuggestionList,
} from "@hovimestari/types";
import { and, between, eq, inArray, ne } from "drizzle-orm";
import { entries, foodPortions, users } from "../../db/schema/index.js";
import { appError } from "../../lib/errors.js";
import { portionVisibleTo } from "../foodScope.js";
import type { ReadContext } from "./context.js";
import { getDay, getDayRange } from "./days.js";
import { listFavouriteFoods } from "./foods.js";
import { leftOutOf } from "./listLeftOut.js";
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
 * What the person leaves out of the list and every fill, as stored on their
 * account. Applied with withoutLeftOut after candidatesOf and before the
 * rule ranks anything, so the list, the fill and the alternatives agree.
 */
export async function storedLeftOut(ctx: ReadContext): Promise<ListLeftOut> {
  const [row] = await ctx.db
    .select({ listLeftOutKinds: users.listLeftOutKinds, listLeftOutSources: users.listLeftOutSources })
    .from(users)
    .where(eq(users.id, ctx.userId));
  // A user gone meanwhile leaves nothing out of an empty library.
  return row ? leftOutOf(row) : { kinds: [], sources: [] };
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
 * person's library, less what they leave out, ranked against it. A past day,
 * an untracked day and a day without targets have no gap, and get no
 * suggestions. Every
 * answer says what is left out, and how many items that took from the list.
 */
export async function getSuggestions(
  ctx: ReadContext,
  date: string,
  { includeOver, limit }: { includeOver: boolean; limit: number },
): Promise<SuggestionList> {
  const none = (leftOut: ListLeftOut): SuggestionList => ({
    date,
    gap: null,
    suggestions: [],
    overCount: 0,
    leftOut,
    leftOutCount: 0,
  });
  if (date < ctx.today) return none(await storedLeftOut(ctx));
  const [day, library, uses, leftOut] = await Promise.all([
    getDay(ctx, date),
    candidatesOf(ctx),
    usesOf(ctx, addDays(date, -USE_WINDOW_DAYS), addDays(date, USE_WINDOW_DAYS)),
    storedLeftOut(ctx),
  ]);
  if (day.gap === null || day.targets === null) return none(leftOut);
  const { kept, leftOutCount } = withoutLeftOut(library, leftOut);
  const ranked = rankCandidates({
    date,
    planned: day.withPlan,
    targets: day.targets,
    candidates: kept,
    uses,
    includeOver,
    limit,
  });
  return { date, gap: day.gap, ...ranked, leftOut, leftOutCount };
}

/** 400 `fill_date_past` when any of `dates` is before the user's today. */
function refusePast(ctx: ReadContext, dates: readonly string[]): void {
  if (dates.some((date) => date < ctx.today)) throw appError("fill_date_past", 400);
}

/** The window of uses around `dates`: 56 days before the first to 56 days after the last. */
const useWindow = (dates: readonly string[]): [string, string] => {
  const { first, last } = spanOf(dates);
  return [addDays(first, -USE_WINDOW_DAYS), addDays(last, USE_WINDOW_DAYS)];
};

/**
 * `POST /fills/propose` and `propose_fill`: a proposal for each of `dates`,
 * from the person's library, less what they leave out, and the rule. It reads the range's days once,
 * the candidates once and the uses once, and writes nothing. Every item in
 * `shownBefore` counts as used on its date, so a different proposal changes
 * the choice within each band. An untracked day gets no items. A date before
 * today: 400 `fill_date_past`.
 */
export async function proposeFillFor(ctx: ReadContext, { dates, shownBefore }: FillProposeBody): Promise<FillProposal> {
  refusePast(ctx, dates);
  const { first, last } = spanOf(dates);
  const [from, to] = useWindow(dates);
  const [range, library, uses, leftOut] = await Promise.all([
    getDayRange(ctx, { from: first, to: last }),
    candidatesOf(ctx),
    usesOf(ctx, from, to),
    storedLeftOut(ctx),
  ]);
  const chosen = new Set(dates);
  const days = range.days
    .filter((day) => chosen.has(day.date))
    .map((day) => ({ date: day.date, before: day.withPlan, targets: day.targets, untracked: day.untracked }));
  const { kept } = withoutLeftOut(library, leftOut);
  return { ...proposeFill({ days, candidates: kept, uses, shownBefore }), leftOut };
}

/**
 * `POST /fills/alternatives` and `get_fill_alternatives`: up to five fitting
 * items for `date` in place of `replace`, none of them left out, ranked against the day with the
 * rest of its proposal added, with the whole proposal counted as used on its
 * dates and every item of the day's proposal left out. Each item the day
 * keeps is read from the library at its proposed amount, and one that is
 * gone from it answers 404 `fill_item_not_found`. A date before today: 400
 * `fill_date_past`. An untracked day and a day without targets have no
 * alternatives, and refuse nothing.
 */
export async function fillAlternatives(
  ctx: ReadContext,
  { date, proposal, replace }: FillAlternativesBody,
): Promise<FillAlternatives> {
  refusePast(ctx, [date]);
  const [from, to] = useWindow([date, ...proposal.map((p) => p.date)]);
  const [day, library, uses, leftOut] = await Promise.all([
    getDay(ctx, date),
    candidatesOf(ctx),
    usesOf(ctx, from, to),
    storedLeftOut(ctx),
  ]);
  // A day with no gap takes no items, so nothing on it is ranked or refused.
  if (day.gap === null || day.targets === null) return { alternatives: [], leftOut };
  const onDay = proposal.filter((p) => p.date === date);
  // The items the day keeps are read from the whole library: one the person
  // has since left out is still on the proposal, and still counts.
  const kept = onDay.flatMap(({ add }) => {
    if (sameRef(addRef(add), replace)) return [];
    const candidate = library.find((c) => sameRef(refOf(c), addRef(add)));
    const item = candidate ? gapItemAt(candidate, add) : null;
    if (item === null) throw appError("fill_item_not_found", 404);
    return [item];
  });
  const { suggestions } = rankCandidates({
    date,
    planned: fillOutcome(day.withPlan, day.targets, kept).after,
    targets: day.targets,
    candidates: withoutLeftOut(library, leftOut).kept,
    uses: [...uses, ...proposal.map((p) => ({ ...addRef(p.add), date: p.date }))],
    exclude: onDay.map((p) => addRef(p.add)),
    includeOver: false,
    limit: MAX_FILL_ALTERNATIVES,
  });
  return { alternatives: suggestions, leftOut };
}
