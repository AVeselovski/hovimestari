import type {
  FineliPortionUnit,
  FoodNameLanguage,
  GroceryInput,
  GroceryInputFood,
  GroceryInputRecipe,
  GroceryStore,
  IngredientUnit,
} from "@hovimestari/types";
import { and, asc, between, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  entries,
  foods,
  groceryBatches,
  groceryChoices,
  groceryItems,
  groceryLists,
  groceryMarks,
  recipeIngredients,
  recipes,
  users,
} from "../db/schema/index.js";
import type { Db, Tx } from "../db/types.js";
import { appError } from "../lib/errors.js";

// The queries the grocery list's read and writes share. Every one is scoped
// by the user. Nothing here computes the list: buildGroceryList does, from
// what these read.

export type GroceryListRow = typeof groceryLists.$inferSelect;

/** The user's list, or undefined. With `lock`, held FOR UPDATE until the transaction ends. */
export async function listRowOf(db: Db | Tx, userId: string, lock = false): Promise<GroceryListRow | undefined> {
  const query = db.select().from(groceryLists).where(eq(groceryLists.userId, userId));
  const [row] = lock ? await query.for("update") : await query;
  return row;
}

/**
 * Servings of the user's planned recipe entries on `from` to `to`, per recipe
 * and day. Servings from a batch, eaten entries and every other kind are
 * left out. With `recipeId`, that recipe's alone.
 */
export async function plannedServings(
  db: Db | Tx,
  userId: string,
  from: string,
  to: string,
  recipeId?: string,
): Promise<{ recipeId: string; date: string; servings: number }[]> {
  const rows = await db
    .select({
      recipeId: entries.recipeId,
      date: entries.date,
      servings: sql<number>`sum(${entries.servings})`.mapWith(Number),
    })
    .from(entries)
    .where(
      and(
        eq(entries.userId, userId),
        between(entries.date, from, to),
        eq(entries.kind, "recipe"),
        eq(entries.status, "planned"),
        isNull(entries.cookId),
        recipeId === undefined ? undefined : eq(entries.recipeId, recipeId),
      ),
    )
    .groupBy(entries.recipeId, entries.date);
  return rows.map((r) => ({ recipeId: r.recipeId as string, date: r.date, servings: r.servings }));
}

/** The user's recipes `ids`, deleted ones too, with their lines in order. */
async function recipesOf(
  db: Db | Tx,
  userId: string,
  ids: string[],
): Promise<Omit<GroceryInputRecipe, "plannedByDay">[]> {
  if (ids.length === 0) return [];
  const [heads, lines] = await Promise.all([
    db
      .select({ id: recipes.id, name: recipes.name, servings: recipes.servings, deletedAt: recipes.deletedAt })
      .from(recipes)
      .where(and(eq(recipes.userId, userId), inArray(recipes.id, ids))),
    db
      .select()
      .from(recipeIngredients)
      .where(and(eq(recipeIngredients.userId, userId), inArray(recipeIngredients.recipeId, ids)))
      .orderBy(asc(recipeIngredients.recipeId), asc(recipeIngredients.position)),
  ]);
  return heads.map((r) => ({
    id: r.id,
    name: r.name,
    deleted: r.deletedAt !== null,
    servings: r.servings,
    lines: lines
      .filter((l) => l.recipeId === r.id)
      .map((l) => ({
        foodId: l.foodId,
        name: l.name,
        grams: l.grams,
        portion:
          l.portionCount === null
            ? null
            : { count: l.portionCount, unit: l.portionUnit as FineliPortionUnit | null, name: l.portionName },
        written: l.writtenAmount === null ? null : { amount: l.writtenAmount, unit: l.writtenUnit as IngredientUnit },
      })),
  }));
}

/** The foods `ids`, read whatever their visibility: a recipe line keeps its food when it is hidden or retired. */
async function foodsOf(db: Db | Tx, ids: string[]): Promise<Map<string, GroceryInputFood>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: foods.id,
      name: foods.name,
      nameEn: foods.nameEn,
      source: foods.source,
      igClass: foods.fineliIgClass,
      fuClass: foods.fineliFuClass,
      type: foods.fineliType,
      process: foods.fineliProcess,
    })
    .from(foods)
    .where(inArray(foods.id, ids));
  return new Map(rows.map(({ id, ...food }) => [id, food]));
}

/** The user's store and food-name language. 404 `user_not_found` for an account deleted meanwhile. */
async function settingsOf(db: Db | Tx, userId: string): Promise<{ store: GroceryStore; language: FoodNameLanguage }> {
  const [user] = await db
    .select({ store: users.groceryStore, language: users.foodNameLanguage })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) throw appError("user_not_found", 404);
  // CHECKs keep both columns to their lists.
  return { store: user.store as GroceryStore, language: user.language as FoodNameLanguage };
}

/** Everything buildGroceryList reads for the user's list `list`, or for no list. */
export async function groceryInputOf(
  db: Db | Tx,
  userId: string,
  today: string,
  list: GroceryListRow | undefined,
): Promise<GroceryInput> {
  const settings = await settingsOf(db, userId);
  const none = { recipes: [], foods: new Map(), batches: [], marks: [], items: [], choices: [] };
  if (!list) return { today, list: null, ...settings, ...none };

  const [planned, batches, marks, items, choices] = await Promise.all([
    plannedServings(db, userId, list.fromDate, list.toDate),
    db.select().from(groceryBatches).where(eq(groceryBatches.listId, list.id)),
    db.select().from(groceryMarks).where(eq(groceryMarks.listId, list.id)),
    db.select().from(groceryItems).where(eq(groceryItems.listId, list.id)).orderBy(asc(groceryItems.createdAt)),
    db
      .select({ key: groceryChoices.key, choice: groceryChoices.choice })
      .from(groceryChoices)
      .where(eq(groceryChoices.userId, userId)),
  ]);
  const byRecipe = new Map<string, Record<string, number>>();
  for (const p of planned) byRecipe.set(p.recipeId, { ...byRecipe.get(p.recipeId), [p.date]: p.servings });
  const heads = await recipesOf(db, userId, [...byRecipe.keys()]);
  const foodIds = [...new Set(heads.flatMap((r) => r.lines.flatMap((l) => (l.foodId ? [l.foodId] : []))))];

  return {
    today,
    list: { id: list.id, from: list.fromDate, to: list.toDate },
    ...settings,
    recipes: heads.map((r) => ({ ...r, plannedByDay: byRecipe.get(r.id) ?? {} })),
    foods: await foodsOf(db, foodIds),
    batches: batches.map((b) => ({
      recipeId: b.recipeId,
      batches: b.batches,
      seenPlanned: b.seenPlanned,
      seenFrom: b.seenFrom,
      seenTo: b.seenTo,
    })),
    marks: marks.map((m) => ({ key: m.key, state: m.state, seen: m.seen, ownName: m.ownName, ownAmount: m.ownAmount })),
    items: items.map((i) => ({ id: i.id, name: i.name, amount: i.amount, aisle: i.aisle })),
    choices,
  };
}
