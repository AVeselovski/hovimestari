import type { AddEntryBody } from "@hovimestari/types";
import { inArray } from "drizzle-orm";
import { entries, removedEntries } from "../../db/schema/index.js";
import type { Tx } from "../../db/types.js";
import { appError } from "../../lib/errors.js";
import { isForeignKeyViolation } from "../../lib/pgErrors.js";
import { basisColumnsOf } from "../entryRows.js";
import { readCookForEntry, readRecipeForEntry } from "../recipeValues.js";
import { gramsOf, readFoodForEntry, readMealForEntry } from "../sourceValues.js";
import type { WriteContext } from "./context.js";

// What the entry writes that insert share: the row an add inserts, the
// refusal a foreign-key failure maps to, and the id rule of a write that
// takes client-chosen ids in a batch (a copy and a plan). entries.ts,
// entryCopies.ts and entryPlans.ts import this file, and it imports none of them.

export type EntryInsert = typeof entries.$inferInsert;

/**
 * A foreign-key failure on an entry insert as what it names, never a 500.
 * Each is a second line of defence that no test reaches: the user lock comes
 * first, and the source is read FOR SHARE (a recipe through `ownRecipe`)
 * until the insert commits, so no delete lands between the read and the insert.
 */
export function sourceRefused(err: unknown): never {
  if (isForeignKeyViolation(err, "entries_user_id_users_id_fk")) throw appError("user_not_found", 404);
  if (isForeignKeyViolation(err, "entries_food_id_foods_id_fk")) throw appError("food_not_found", 404);
  if (isForeignKeyViolation(err, "entries_saved_meal_user_fk")) throw appError("saved_meal_not_found", 404);
  if (isForeignKeyViolation(err, "entries_recipe_user_fk")) throw appError("recipe_not_found", 404);
  if (isForeignKeyViolation(err, "entries_cook_fk")) throw appError("cook_not_found", 404);
  throw err;
}

/** The row to insert for `body`, with its basis read from its source FOR SHARE. */
export async function valuesFor(tx: Tx, ctx: WriteContext, body: AddEntryBody): Promise<EntryInsert> {
  const common = {
    id: body.id,
    userId: ctx.userId,
    date: body.date,
    status: body.status,
    eatenAt: body.status === "eaten" ? ctx.now : null,
    kind: body.kind,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
  switch (body.kind) {
    case "food": {
      const basis = await readFoodForEntry(tx, ctx, body.foodId);
      const amount = await gramsOf(tx, ctx, body.foodId, body.amount);
      return { ...common, foodId: body.foodId, ...amount, ...basisColumnsOf(basis) };
    }
    case "saved_meal": {
      const basis = await readMealForEntry(tx, ctx, body.savedMealId);
      return { ...common, savedMealId: body.savedMealId, mealCount: body.count, ...basisColumnsOf(basis) };
    }
    case "recipe": {
      // Servings from a logged batch take the cook's basis, which every entry from it shares.
      const cookId = body.cookId ?? null;
      const basis =
        cookId === null
          ? await readRecipeForEntry(tx, ctx, body.recipeId)
          : await readCookForEntry(tx, ctx, body.recipeId, cookId);
      return { ...common, recipeId: body.recipeId, servings: body.servings, cookId, ...basisColumnsOf(basis) };
    }
    case "estimate":
      return { ...common, name: body.name, note: body.note, ...basisColumnsOf(body.figures) };
  }
}

/**
 * The ids of `ids` still to write, in lower case, read under the user lock.
 * An id another user holds or removed answers 409 `entry_id_taken`. One the
 * user holds is skipped, and so is one they removed, so a late retry never
 * brings back what Undo took. Ids compare without case, as Postgres compares
 * uuids: a client may send one in upper case.
 */
export async function newIds(tx: Tx, userId: string, ids: string[]): Promise<Set<string>> {
  const [held, removed] = await Promise.all([
    tx.select({ id: entries.id, userId: entries.userId }).from(entries).where(inArray(entries.id, ids)),
    tx
      .select({ id: removedEntries.id, userId: removedEntries.userId })
      .from(removedEntries)
      .where(inArray(removedEntries.id, ids)),
  ]);
  const taken = [...held, ...removed];
  if (taken.some((t) => t.userId !== userId)) throw appError("entry_id_taken", 409);
  const done = new Set(taken.map((t) => t.id.toLowerCase()));
  return new Set(ids.map((id) => id.toLowerCase()).filter((id) => !done.has(id)));
}

/**
 * After inserts that skipped on conflict: 409 `entry_id_taken` if another
 * user holds any of `ids`. A repeat of the same write in flight that took
 * them is the user's own, and passes.
 */
export async function refuseForeignHolders(tx: Tx, userId: string, ids: string[]): Promise<void> {
  const holders = await tx.select({ userId: entries.userId }).from(entries).where(inArray(entries.id, ids));
  if (holders.some((h) => h.userId !== userId)) throw appError("entry_id_taken", 409);
}
