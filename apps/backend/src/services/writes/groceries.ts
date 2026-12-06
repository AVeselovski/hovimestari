import {
  buildGroceryList,
  MAX_GROCERY_ITEMS,
  MAX_GROCERY_MARKS,
  planBatchesOf,
  seenToKeep,
  type GroceryBatchesBody,
  type GroceryDaysBody,
  type GroceryItemBody,
  type GroceryLineChangeBody,
  type GroceryList,
  type GroceryRemovalsBody,
  type GrocerySeen,
  type GroceryTicksBody,
} from "@hovimestari/types";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  groceryBatches,
  groceryChoices,
  groceryItems,
  groceryLists,
  groceryMarks,
  recipes,
  users,
} from "../../db/schema/index.js";
import type { Tx } from "../../db/types.js";
import { appError } from "../../lib/errors.js";
import { isUniqueViolation } from "../../lib/pgErrors.js";
import { groceryInputOf, listRowOf, plannedServings, type GroceryListRow } from "../groceryRows.js";
import { getGroceryList } from "../reads/groceries.js";
import { lockUserForWrite } from "../sourceValues.js";
import type { WriteContext, WriteOutcome } from "./context.js";

// Every write to the list runs in one transaction: the user's row FOR KEY
// SHARE, as every entry write takes it, then the user's list FOR UPDATE, then
// a check that the list in the path is still that list. Two devices' writes
// to one list run one after the other, and a write naming a list that Clear
// removed is refused with grocery_list_changed. Every write is a set or
// carries a client id, so a retry changes nothing twice.

/** The user's list, held FOR UPDATE, when it is the list `id`. Else 409 `grocery_list_changed`. */
async function lockList(tx: Tx, ctx: WriteContext, id: string): Promise<GroceryListRow> {
  await lockUserForWrite(tx, ctx.userId);
  const list = await listRowOf(tx, ctx.userId, true);
  if (!list || list.id !== id.toLowerCase()) throw appError("grocery_list_changed", 409);
  return list;
}

/** The list as it reads now, for the answer of a write. */
const answer = async <O extends WriteOutcome<unknown>["outcome"]>(ctx: WriteContext, outcome: O) => ({
  value: await getGroceryList(ctx),
  outcome,
});

/**
 * Sets the list's days. With no list, `ifList` null creates one under `id`.
 * The list `id` itself is a replay. The list `ifList` moves to the new days
 * when they share one with its days, keeping every tick, count, item and
 * change. When they share none it is replaced by a new list `id`. Anything
 * else is 409 `grocery_list_changed`. A first create has no list row to lock,
 * so this takes the user's row FOR NO KEY UPDATE: two first creates queue.
 */
export async function setGroceryDays(ctx: WriteContext, body: GroceryDaysBody): Promise<WriteOutcome<GroceryList>> {
  const id = body.id.toLowerCase();
  const ifList = body.ifList?.toLowerCase() ?? null;
  const write = () =>
    ctx.db.transaction(async (tx) => {
      const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, ctx.userId)).for("no key update");
      if (!user) throw appError("user_not_found", 404);
      const list = await listRowOf(tx, ctx.userId, true);
      const create = async () => {
        // An id another account's list holds: the same refusal as a list changed meanwhile.
        const [other] = await tx.select({ id: groceryLists.id }).from(groceryLists).where(eq(groceryLists.id, id));
        if (other) throw appError("grocery_list_changed", 409);
        await tx.insert(groceryLists).values({ id, userId: ctx.userId, fromDate: body.from, toDate: body.to });
        return "created" as const;
      };
      if (!list) {
        if (ifList !== null) throw appError("grocery_list_changed", 409);
        return create();
      }
      if (list.id === id) return "replayed" as const;
      if (list.id !== ifList) throw appError("grocery_list_changed", 409);
      if (body.from <= list.toDate && body.to >= list.fromDate) {
        if (body.from === list.fromDate && body.to === list.toDate) return "unchanged" as const;
        await tx
          .update(groceryLists)
          .set({ fromDate: body.from, toDate: body.to, updatedAt: ctx.now })
          .where(eq(groceryLists.id, list.id));
        return "changed" as const;
      }
      await tx.delete(groceryLists).where(eq(groceryLists.id, list.id));
      return create();
    });
  let outcome: Awaited<ReturnType<typeof write>>;
  try {
    outcome = await write();
  } catch (err) {
    // Another account created a list under the same id meanwhile.
    if (isUniqueViolation(err, "grocery_lists_pkey")) throw appError("grocery_list_changed", 409);
    throw err;
  }
  return answer(ctx, outcome);
}

/** Deletes the list `id` with every tick, count, change and item on it. Aisle choices and lines left off stay. */
export async function clearGroceryList(ctx: WriteContext, id: string): Promise<WriteOutcome<null>> {
  const deleted = await ctx.db.transaction(async (tx) => {
    await lockUserForWrite(tx, ctx.userId);
    const list = await listRowOf(tx, ctx.userId, true);
    if (!list || list.id !== id.toLowerCase()) return false;
    await tx.delete(groceryLists).where(eq(groceryLists.id, list.id));
    return true;
  });
  return { value: null, outcome: deleted ? "deleted" : "unchanged" };
}

/**
 * Sets the batches of one recipe on the list, stored against the servings
 * and days the person saw, never what the server reads now: a fill landing
 * between their read and their press is not silently agreed to. The plan's
 * own count now deletes the row, so the recipe follows the plan again.
 */
export async function setGroceryBatches(
  ctx: WriteContext,
  listId: string,
  body: GroceryBatchesBody,
): Promise<WriteOutcome<GroceryList>> {
  const recipeId = body.recipeId.toLowerCase();
  await ctx.db.transaction(async (tx) => {
    const list = await lockList(tx, ctx, listId);
    const planned = await plannedServings(tx, ctx.userId, list.fromDate, list.toDate, recipeId);
    const plannedByDay = Object.fromEntries(planned.filter((p) => p.servings > 0).map((p) => [p.date, p.servings]));
    const [recipe] = await tx
      .select({ servings: recipes.servings })
      .from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, ctx.userId)));
    if (!recipe || Object.keys(plannedByDay).length === 0) throw appError("grocery_recipe_not_on_list", 404);
    const key = and(eq(groceryBatches.listId, list.id), eq(groceryBatches.recipeId, recipeId));
    if (body.batches === planBatchesOf(plannedByDay, recipe.servings)) {
      await tx.delete(groceryBatches).where(key);
      return;
    }
    const values = {
      batches: body.batches,
      seenPlanned: body.seen.planned,
      seenFrom: body.seen.from,
      seenTo: body.seen.to,
      updatedAt: ctx.now,
    };
    await tx
      .insert(groceryBatches)
      .values({ listId: list.id, userId: ctx.userId, recipeId, ...values })
      .onConflictDoUpdate({ target: [groceryBatches.listId, groceryBatches.recipeId], set: values });
  });
  return answer(ctx, "changed");
}

/** Refuses a write that would take the list past MAX_GROCERY_MARKS marks, counting the keys that have none yet. */
async function checkMarkRoom(tx: Tx, listId: string, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const [held] = await tx.select({ n: count() }).from(groceryMarks).where(eq(groceryMarks.listId, listId));
  const [have] = await tx
    .select({ n: count() })
    .from(groceryMarks)
    .where(and(eq(groceryMarks.listId, listId), inArray(groceryMarks.key, keys)));
  if (held.n - have.n + keys.length > MAX_GROCERY_MARKS) throw appError("grocery_marks_too_many", 400);
}

/** The keys of `keys` that name an item not on the list `listId`: the one kind of key a mark is never stored for. */
async function goneItemKeys(tx: Tx, listId: string, keys: string[]): Promise<Set<string>> {
  const ids = keys.filter((k) => k.startsWith("h:")).map((k) => k.slice(2));
  if (ids.length === 0) return new Set();
  const found = await tx
    .select({ id: groceryItems.id })
    .from(groceryItems)
    .where(and(eq(groceryItems.listId, listId), inArray(groceryItems.id, ids)));
  const present = new Set(found.map((f) => f.id));
  return new Set(ids.filter((id) => !present.has(id)).map((id) => `h:${id}`));
}

/** Deletes the marks of `keys` that hold nothing any more. */
async function dropEmptyMarks(tx: Tx, listId: string, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await tx
    .delete(groceryMarks)
    .where(
      and(
        eq(groceryMarks.listId, listId),
        inArray(groceryMarks.key, keys),
        isNull(groceryMarks.state),
        isNull(groceryMarks.ownName),
        isNull(groceryMarks.ownAmount),
      ),
    );
}

/**
 * The lines of a tick or a removal, each with its `seen`. Their body's schema
 * refuses a line without one before a write runs, so this only gives the type
 * what the schema checked. A line without one here is a fault in the caller.
 */
function withSeen(lines: { key: string; seen?: GrocerySeen }[]): { key: string; seen: GrocerySeen }[] {
  return lines.map(({ key, seen }) => {
    if (seen === undefined) throw new Error(`A grocery line reached its write without the seen its schema requires`);
    return { key, seen };
  });
}

/** Stores `state` with what was seen on each line of `lines`, upserting its mark. */
async function markLines(
  tx: Tx,
  ctx: WriteContext,
  listId: string,
  state: "ticked" | "removed",
  lines: { key: string; seen: GrocerySeen }[],
): Promise<void> {
  if (lines.length === 0) return;
  await checkMarkRoom(
    tx,
    listId,
    lines.map((l) => l.key),
  );
  await tx
    .insert(groceryMarks)
    .values(
      lines.map((l) => ({
        listId,
        userId: ctx.userId,
        key: l.key,
        state,
        seen: seenToKeep(l.seen),
        stateAt: ctx.now,
      })),
    )
    .onConflictDoUpdate({
      target: [groceryMarks.listId, groceryMarks.key],
      set: {
        state: sql`excluded.state`,
        seen: sql`excluded.seen`,
        stateAt: sql`excluded.state_at`,
        updatedAt: sql`excluded.state_at`,
      },
    });
}

/** Clears `state` from the marks of `keys` that hold it, and deletes a mark left empty. Answers the keys it cleared. */
async function unmarkLines(
  tx: Tx,
  ctx: WriteContext,
  listId: string,
  state: "ticked" | "removed",
  keys: string[],
): Promise<string[]> {
  const cleared = await tx
    .update(groceryMarks)
    .set({ state: null, seen: null, stateAt: null, updatedAt: ctx.now })
    .where(and(eq(groceryMarks.listId, listId), inArray(groceryMarks.key, keys), eq(groceryMarks.state, state)))
    .returning({ key: groceryMarks.key });
  await dropEmptyMarks(tx, listId, keys);
  return cleared.map((c) => c.key);
}

/**
 * Ticks or unticks lines. A tick is stored for a food or a name whatever the
 * plan holds now, since a line the plan dropped while a phone waited may come
 * back and its `seen` then judges it. A tick for an item that does not exist
 * is skipped. Unticking a removed line changes nothing. A line already ticked
 * keeps the tick it has, unless the list shows that tick lapsed: then the new
 * `seen` replaces it. Answers the keys whose tick changed: a tick where there
 * was none, a lapsed tick sent again, or a tick taken away.
 */
export async function setGroceryTicks(
  ctx: WriteContext,
  listId: string,
  body: GroceryTicksBody,
): Promise<WriteOutcome<string[]>> {
  const changed = await ctx.db.transaction(async (tx) => {
    const list = await lockList(tx, ctx, listId);
    const gone = await goneItemKeys(
      tx,
      list.id,
      body.lines.map((l) => l.key),
    );
    const lines = body.lines.filter((l) => !gone.has(l.key));
    const keys = lines.map((l) => l.key);
    if (keys.length === 0) return [];
    if (!body.ticked) return unmarkLines(tx, ctx, list.id, "ticked", keys);
    const held = await heldMarks(tx, ctx, list, "ticked", keys);
    const ticks = withSeen(lines.filter((l) => !held.has(l.key)));
    await markLines(tx, ctx, list.id, "ticked", ticks);
    return ticks.map((l) => l.key);
  });
  return { value: changed, outcome: changed.length > 0 ? "changed" : "unchanged" };
}

/**
 * The keys among `keys` with a mark of `state` stored that still holds. A
 * mark has lapsed when the list shows its line asking for more: a ticked line
 * shown not ticked, a removed line back in its aisle, either one left off. A
 * mark whose line the list does not show at all is dormant, and holds. The
 * list is built only when a key has such a mark.
 */
async function heldMarks(
  tx: Tx,
  ctx: WriteContext,
  list: GroceryListRow,
  state: "ticked" | "removed",
  keys: string[],
): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const stored = await tx
    .select({ key: groceryMarks.key })
    .from(groceryMarks)
    .where(and(eq(groceryMarks.listId, list.id), inArray(groceryMarks.key, keys), eq(groceryMarks.state, state)));
  if (stored.length === 0) return new Set();
  const shown = buildGroceryList(await groceryInputOf(tx, ctx.userId, ctx.today, list));
  const lapsed = new Set(
    [...shown.aisles.flatMap((a) => a.lines), ...shown.leftOff].filter((l) => l.more !== null).map((l) => l.key),
  );
  return new Set(stored.map((m) => m.key).filter((k) => !lapsed.has(k)));
}

/** The keys among `keys` of lines the person leaves off their lists. */
async function leftOffKeys(tx: Tx, userId: string, keys: string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const rows = await tx
    .select({ key: groceryChoices.key })
    .from(groceryChoices)
    .where(and(eq(groceryChoices.userId, userId), inArray(groceryChoices.key, keys), eq(groceryChoices.choice, "off")));
  return new Set(rows.map((r) => r.key));
}

/**
 * Removes lines, or puts removed lines back (the Undo of a removal). A removed
 * item is deleted with its mark. Any other line is marked removed with what
 * was seen, and comes back when the plan needs more of it. A line already
 * removed keeps the removal it has, unless the list shows that removal lapsed:
 * then the new `seen` replaces it. A line left off the person's lists is not
 * among the list's lines, so there is nothing to remove: it is skipped, and
 * putting it back brings it back.
 */
export async function setGroceryRemovals(
  ctx: WriteContext,
  listId: string,
  body: GroceryRemovalsBody,
): Promise<WriteOutcome<GroceryList>> {
  await ctx.db.transaction(async (tx) => {
    const list = await lockList(tx, ctx, listId);
    const keys = body.lines.map((l) => l.key);
    if (!body.removed) {
      await unmarkLines(tx, ctx, list.id, "removed", keys);
      return;
    }
    const gone = await goneItemKeys(tx, list.id, keys);
    const itemIds = keys.filter((k) => k.startsWith("h:") && !gone.has(k)).map((k) => k.slice(2));
    if (itemIds.length > 0) {
      await tx.delete(groceryMarks).where(
        and(
          eq(groceryMarks.listId, list.id),
          inArray(
            groceryMarks.key,
            itemIds.map((id) => `h:${id}`),
          ),
        ),
      );
      await tx.delete(groceryItems).where(and(eq(groceryItems.listId, list.id), inArray(groceryItems.id, itemIds)));
    }
    const planLines = body.lines.filter((l) => !l.key.startsWith("h:"));
    const off = await leftOffKeys(
      tx,
      ctx.userId,
      planLines.map((l) => l.key),
    );
    const held = await heldMarks(
      tx,
      ctx,
      list,
      "removed",
      planLines.map((l) => l.key),
    );
    await markLines(
      tx,
      ctx,
      list.id,
      "removed",
      withSeen(planLines.filter((l) => !off.has(l.key) && !held.has(l.key))),
    );
  });
  return answer(ctx, "changed");
}

/** Adds an item of the person's own. The same id with the same fields is a replay. */
export async function addGroceryItem(
  ctx: WriteContext,
  listId: string,
  body: GroceryItemBody,
): Promise<WriteOutcome<GroceryList>> {
  const id = body.id.toLowerCase();
  let outcome: "created" | "replayed";
  try {
    outcome = await ctx.db.transaction(async (tx) => {
      const list = await lockList(tx, ctx, listId);
      const [held] = await tx.select().from(groceryItems).where(eq(groceryItems.id, id));
      if (held) {
        const same =
          held.listId === list.id &&
          held.name === body.name &&
          held.amount === body.amount &&
          held.aisle === body.aisle;
        if (!same) throw appError("grocery_item_id_taken", 409);
        return "replayed" as const;
      }
      const [items] = await tx.select({ n: count() }).from(groceryItems).where(eq(groceryItems.listId, list.id));
      if (items.n >= MAX_GROCERY_ITEMS) throw appError("grocery_items_too_many", 400);
      await tx.insert(groceryItems).values({ ...body, id, listId: list.id, userId: ctx.userId });
      return "created" as const;
    });
  } catch (err) {
    // Another account added an item under the same id meanwhile.
    if (isUniqueViolation(err, "grocery_items_pkey")) throw appError("grocery_item_id_taken", 409);
    throw err;
  }
  return answer(ctx, outcome);
}

/**
 * Changes one line. A line of the plan must be on the list now, in an aisle
 * or left off. Its own name and amount go to its mark, an aisle to the
 * person's choice for its food or name, kept for later lists, and leftOff
 * leaves it off every later list or puts it back. An item's name, amount and
 * aisle change on the item itself.
 */
export async function changeGroceryLine(
  ctx: WriteContext,
  listId: string,
  body: GroceryLineChangeBody,
): Promise<WriteOutcome<GroceryList>> {
  await ctx.db.transaction(async (tx) => {
    const list = await lockList(tx, ctx, listId);
    if (body.key.startsWith("h:")) {
      if (body.name === null) throw appError("grocery_name_required", 400);
      const set = {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.amount !== undefined && { amount: body.amount }),
        ...(body.aisle !== undefined && { aisle: body.aisle }),
      };
      const changed = await tx
        .update(groceryItems)
        .set(set)
        .where(and(eq(groceryItems.listId, list.id), eq(groceryItems.id, body.key.slice(2))))
        .returning({ id: groceryItems.id });
      if (changed.length === 0) throw appError("grocery_line_not_found", 404);
      return;
    }

    // The list as the plan names it: without the person's own names, so a name equal to the plan's is no change.
    const input = await groceryInputOf(tx, ctx.userId, ctx.today, list);
    const shown = buildGroceryList({ ...input, marks: input.marks.map((m) => ({ ...m, ownName: null })) });
    const line = [...shown.aisles.flatMap((a) => a.lines), ...shown.leftOff].find((l) => l.key === body.key);
    if (!line) throw appError("grocery_line_not_found", 404);

    if (body.name !== undefined || body.amount !== undefined) {
      const own = {
        ...(body.name !== undefined && { ownName: body.name === line.name ? null : body.name }),
        ...(body.amount !== undefined && { ownAmount: body.amount }),
      };
      // A write that only puts back the plan's name or amount on a line with no mark stores nothing.
      const putsBack = Object.values(own).every((v) => v === null);
      if (!putsBack) await checkMarkRoom(tx, list.id, [body.key]);
      await tx
        .insert(groceryMarks)
        .values({ listId: list.id, userId: ctx.userId, key: body.key, ...own, updatedAt: ctx.now })
        .onConflictDoUpdate({ target: [groceryMarks.listId, groceryMarks.key], set: { ...own, updatedAt: ctx.now } });
      await dropEmptyMarks(tx, list.id, [body.key]);
    }
    const choice = body.leftOff === true ? "off" : body.aisle;
    if (choice !== undefined) {
      await tx
        .insert(groceryChoices)
        .values({ userId: ctx.userId, key: body.key, choice, updatedAt: ctx.now })
        .onConflictDoUpdate({
          target: [groceryChoices.userId, groceryChoices.key],
          set: { choice, updatedAt: ctx.now },
        });
    } else if (body.leftOff === false) {
      await tx
        .delete(groceryChoices)
        .where(
          and(
            eq(groceryChoices.userId, ctx.userId),
            eq(groceryChoices.key, body.key),
            eq(groceryChoices.choice, "off"),
          ),
        );
    }
  });
  return answer(ctx, "changed");
}
