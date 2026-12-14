import {
  FINELI_PORTION_UNITS,
  type FavouriteFoodList,
  type FoodDetail,
  type FoodFilter,
  type FoodList,
  type FoodSearchResult,
  type Portion,
} from "@hovimestari/types";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { foodFavourites, foodLookups, foodPortions, foods } from "../../db/schema/index.js";
import { appError } from "../../lib/errors.js";
import { isUuid } from "../../lib/isUuid.js";
import { foodFilterWhere } from "../foodFilter.js";
import { byName, displayName, portionOf, summaryColumns, summaryOf } from "../foodRows.js";
import { portionVisibleTo, visibleFood, visibleTo } from "../foodScope.js";
import { NEAR_BELOW, nearQuery, searchQuery, searchWords, type SearchScope } from "../foodSearch.js";
import { barcodeIsAnyFormOfStored, ownFoodScanOrder } from "../ownBarcode.js";
import type { ReadContext } from "./context.js";
import { lastAmountsOf } from "./log.js";

/**
 * Foods whose names hold every word of `q`, ranked by the search rule, at
 * most `limit`. When `q` has two words or more and fewer foods than
 * `min(limit, NEAR_BELOW)` hold them all, `near` lists the foods that hold all
 * words but one. A query with no word of two characters or more answers
 * neither.
 *
 * With `own`, the user's own foods that hold every word come apart in `own`,
 * at most `limit`, and `foods` and `near` read the other foods only. The near
 * list is read on the two lists counted together, so it is read for exactly
 * the searches that read it without `own`. An own food that holds all words but
 * one is in no list. Every caller passes the pool, never a transaction, so
 * the two ranked lists run at once.
 *
 * With `favourites`, every list keeps the user's favourites alone. The test
 * runs in each query before its limit (`foodFilterWhere`), so a favourite far
 * down the whole search is still found.
 */
export async function searchFoods(
  ctx: ReadContext,
  { q, limit, own, ...filter }: { q: string; limit: number; own?: boolean } & FoodFilter,
): Promise<FoodSearchResult> {
  const words = await searchWords(ctx.db, q);
  const empty = { foods: [], near: [] };
  if (words.length === 0) return own ? { ...empty, own: [] } : empty;
  const scope: SearchScope = own ? "catalogue" : "all";
  const where = foodFilterWhere(ctx.userId, filter);
  const [mine, rows] = await Promise.all([
    own ? searchQuery(ctx.db, ctx.userId, words, { limit, scope: "own", where }) : [],
    searchQuery(ctx.db, ctx.userId, words, { limit, scope, where }),
  ]);
  const few = words.length >= 2 && mine.length + rows.length < Math.min(limit, NEAR_BELOW);
  const near = few ? notAmong(rows, await nearQuery(ctx.db, ctx.userId, words, { scope, where })) : [];
  const answer = { foods: rows.map(summaryOf), near: near.map(summaryOf) };
  return own ? { ...answer, own: mine.map(summaryOf) } : answer;
}

/**
 * `near` without the foods `found` holds. The two lists are read by two
 * statements, so an own food renamed between them could be in both.
 */
export function notAmong<T extends { id: string }>(found: ReadonlyArray<{ id: string }>, near: T[]): T[] {
  const ids = new Set(found.map((f) => f.id));
  return near.filter((f) => !ids.has(f.id));
}

/**
 * The user's favourite foods, newest favourite first, at most `limit`, each
 * with the amount the user last ate of it. Retired foods stay.
 */
export async function listFavouriteFoods(ctx: ReadContext, { limit }: { limit: number }): Promise<FavouriteFoodList> {
  const rows = await ctx.db
    .select(summaryColumns(ctx.userId))
    .from(foods)
    .innerJoin(foodFavourites, and(eq(foodFavourites.foodId, foods.id), eq(foodFavourites.userId, ctx.userId)))
    .where(visibleTo(ctx.userId))
    .orderBy(desc(foodFavourites.createdAt), asc(foods.id))
    .limit(limit);
  const last = await lastAmountsOf(
    ctx.db,
    ctx.userId,
    rows.map((r) => r.id),
  );
  return { foods: rows.map((r) => ({ ...summaryOf(r), lastAmount: last.get(r.id) ?? null })) };
}

/** The user's own foods, in Finnish alphabetical order, at most `limit`. */
export async function listOwnFoods(ctx: ReadContext, { limit }: { limit: number }): Promise<FoodList> {
  const rows = await ctx.db
    .select(summaryColumns(ctx.userId))
    .from(foods)
    .where(and(eq(foods.source, "user"), eq(foods.userId, ctx.userId), visibleTo(ctx.userId)))
    .orderBy(byName(displayName(ctx.userId)), asc(foods.id))
    .limit(limit);
  return { foods: rows.map(summaryOf) };
}

/**
 * The Open Food Facts products the user, or their assistant, looked up by
 * barcode, the latest lookup first, at most `limit`. A lookup that found one
 * of the user's own foods kept no row, so own foods are never here. A product
 * retired since, or one the user can no longer see, is left out.
 */
export async function listScannedFoods(ctx: ReadContext, { limit }: { limit: number }): Promise<FoodList> {
  const rows = await ctx.db
    .select(summaryColumns(ctx.userId))
    .from(foodLookups)
    .innerJoin(foods, eq(foods.id, foodLookups.foodId))
    .where(and(eq(foodLookups.userId, ctx.userId), visibleTo(ctx.userId), isNull(foods.retiredAt)))
    .orderBy(desc(foodLookups.lookedUpAt), asc(foods.id))
    .limit(limit);
  return { foods: rows.map(summaryOf) };
}

/**
 * The portions of food `foodId` the user may see: Fineli's in the fixed unit
 * order, then the user's by name. None when the user cannot see the food.
 */
export async function portionsOf(ctx: ReadContext, foodId: string): Promise<Portion[]> {
  const units = sql.join(
    FINELI_PORTION_UNITS.map((u) => sql`${u}`),
    sql`, `,
  );
  const unitOrder = sql`array_position(ARRAY[${units}]::text[], ${foodPortions.fineliUnit})`;
  const rows = await ctx.db
    .select({ portion: foodPortions })
    .from(foodPortions)
    .innerJoin(foods, eq(foods.id, foodPortions.foodId))
    .where(and(visibleFood(ctx.userId, foodId), portionVisibleTo(ctx.userId)))
    .orderBy(sql`${unitOrder} NULLS LAST`, byName(foodPortions.name), asc(foodPortions.id));
  return rows.map((r) => portionOf(r.portion, ctx.userId));
}

/**
 * The user's own food that has `barcode` in any of its forms, by the rule a lookup finds an own food by
 * (`barcodeIsAnyFormOf`), or null. When two hold it in two digit forms, the one a scan finds: changed last, then the
 * greater id. A deleted own food has let its barcode go.
 */
async function ownFoodWith(ctx: ReadContext, barcode: string): Promise<{ id: string; name: string } | null> {
  const [own] = await ctx.db
    .select({ id: foods.id, name: displayName(ctx.userId) })
    .from(foods)
    .where(
      and(
        eq(foods.source, "user"),
        eq(foods.userId, ctx.userId),
        isNull(foods.deletedAt),
        barcodeIsAnyFormOfStored(barcode),
      ),
    )
    .orderBy(...ownFoodScanOrder)
    .limit(1);
  return own ?? null;
}

/**
 * One food with its portions and the amount the user last ate of it, and whether one of the user's own foods
 * already has its barcode (`barcodeInOwnFood`) and which one (`ownFoodWithBarcode`), so a copy of it can leave the
 * barcode out and say why. An unknown id, a
 * malformed one and another user's own food all answer 404 `food_not_found`, so a response never tells that a
 * food exists. A retired food is still readable.
 */
export async function getFood(ctx: ReadContext, id: string): Promise<FoodDetail> {
  if (!isUuid(id)) throw appError("food_not_found", 404);
  const [row] = await ctx.db
    .select({
      ...summaryColumns(ctx.userId),
      barcode: foods.barcode,
      fineliId: foods.fineliId,
      fineliType: foods.fineliType,
      fineliProcess: foods.fineliProcess,
    })
    .from(foods)
    .where(visibleFood(ctx.userId, id));
  if (!row) throw appError("food_not_found", 404);
  const summary = summaryOf(row);
  const { barcode } = row;
  const [ownFoodWithBarcode, portions, lastAmounts] = await Promise.all([
    summary.source !== "user" && barcode !== null ? ownFoodWith(ctx, barcode) : null,
    portionsOf(ctx, id),
    lastAmountsOf(ctx.db, ctx.userId, [id]),
  ]);
  return {
    ...summary,
    barcode,
    barcodeInOwnFood: ownFoodWithBarcode !== null,
    ownFoodWithBarcode,
    fineli:
      row.fineliId === null ? null : { id: row.fineliId, type: row.fineliType ?? "", process: row.fineliProcess ?? "" },
    portions,
    lastAmount: lastAmounts.get(id) ?? null,
  };
}
