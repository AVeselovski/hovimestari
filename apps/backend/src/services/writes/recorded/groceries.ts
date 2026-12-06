import {
  GroceryBatchesBodySchema,
  GroceryDaysBodySchema,
  GroceryItemBodySchema,
  GroceryLineChangeBodySchema,
  GroceryRemovalsBodySchema,
  GroceryTicksBodySchema,
  type GroceryAisle,
  type GroceryChangeSummary,
  type GroceryLine,
  type GroceryLineFieldChange,
  type GroceryList,
  type GrocerySeen,
} from "@hovimestari/types";
import { randomUUID } from "node:crypto";
import type { Tx } from "../../../db/types.js";
import { parseBody } from "../../../lib/parseBody.js";
import { listRowOf } from "../../groceryRows.js";
import type { ReadContext } from "../../reads/context.js";
import { getGroceryList } from "../../reads/groceries.js";
import { recordedWrite, type AssistantActor, type ChangeRecord, type Replay } from "../changeRecord.js";
import type { WriteContext } from "../context.js";
import {
  addGroceryItem,
  changeGroceryLine,
  clearGroceryList,
  setGroceryBatches,
  setGroceryDays,
  setGroceryRemovals,
  setGroceryTicks,
} from "../groceries.js";

// ---------------------------------------------------------------------------
// The grocery list writes an assistant makes (grocery list design, slice
// G2), each through the service its REST route calls, inside
// `recordedWrite`. The app makes every id. Each before-read holds the list's
// row FOR UPDATE, as the service does, and reads the list as it shows. The
// record is the difference between that list and the list after the write,
// so a write that changes nothing the list shows records nothing: a tick on
// a line already ticked, a count set to the count in use, the days the list
// already has.
//
// Setting the days can create the list, which has no row to lock yet, so it
// takes the user's row FOR NO KEY UPDATE first, as its service does. Every
// other write takes it FOR KEY SHARE.
// ---------------------------------------------------------------------------

/** The list as it shows now, its row held FOR UPDATE as the service holds it. */
async function lockedList(tx: Tx, ctx: WriteContext): Promise<GroceryList> {
  await listRowOf(tx, ctx.userId, true);
  return getGroceryList({ ...ctx, db: tx });
}

/** Every line the list shows: in its aisles, then left off. */
const linesOf = (list: GroceryList): GroceryLine[] => [...list.aisles.flatMap((a) => a.lines), ...list.leftOff];
const lineOf = (list: GroceryList, key: string): GroceryLine | undefined => linesOf(list).find((l) => l.key === key);
const isLeftOff = (list: GroceryList, key: string): boolean => list.leftOff.some((l) => l.key === key);

/** What the list shows of line `key`: where it sits, whether it is ticked, and its `more`. null when it shows no such line. */
function shownAs(list: GroceryList, key: string): string | null {
  const line = lineOf(list, key);
  if (!line) return null;
  return JSON.stringify([isLeftOff(list, key) ? "leftOff" : line.aisle, line.ticked, line.more]);
}

/** The names of the lines among `keys` the list shows otherwise after the write than before it. */
const changedLines = (before: GroceryList, after: GroceryList, keys: string[]): string[] =>
  keys.flatMap((key) => {
    if (shownAs(before, key) === shownAs(after, key)) return [];
    return [(lineOf(before, key) ?? lineOf(after, key))!.name];
  });

/** A record of the list `listId`, with the ids it touched after it. */
const recordOf = (
  action: ChangeRecord["action"],
  listId: string,
  summary: GroceryChangeSummary,
  ids: string[] = [],
): ChangeRecord => ({ action, entityIds: [listId, ...ids], summary });

/** `set_grocery_days`: the list's days, a new list when there is none or the days share none with its days. */
export async function recordedSetGroceryDays(
  ctx: WriteContext,
  via: AssistantActor,
  args: { listId: string | null; from: string; to: string },
) {
  const body = parseBody(GroceryDaysBodySchema, {
    id: randomUUID(),
    ifList: args.listId,
    from: args.from,
    to: args.to,
  });
  return recordedWrite(ctx, via, {
    userLock: "no key update",
    before: lockedList,
    run: (c) => setGroceryDays(c, body),
    record: (before, { value: after }): ChangeRecord | null => {
      const was = before.list;
      const now = after.list;
      if (!now || (was?.id === now.id && was.from === now.from && was.to === now.to)) return null;
      return recordOf("grocery_list.days_set", now.id, {
        entity: "grocery_list",
        change: "days",
        days: { from: now.from, to: now.to },
        before: was ? { from: was.from, to: was.to } : null,
        started: was?.id !== now.id,
      });
    },
  });
}

/** `clear_grocery_list`: deletes the list `listId`. A list already gone changes nothing. */
export async function recordedClearGroceryList(ctx: WriteContext, via: AssistantActor, listId: string) {
  return recordedWrite(ctx, via, {
    userLock: "key share",
    before: lockedList,
    run: async (c) => {
      const { outcome } = await clearGroceryList(c, listId);
      return { outcome, value: await getGroceryList(c) };
    },
    record: (before, { outcome }): ChangeRecord | null => {
      if (outcome !== "deleted" || !before.list) return null;
      const { id, from, to } = before.list;
      return recordOf("grocery_list.cleared", id, { entity: "grocery_list", change: "cleared", days: { from, to } });
    },
  });
}

/** `set_grocery_batches`: a recipe's whole batches on the list, against the servings and days the assistant read. */
export async function recordedSetGroceryBatches(
  ctx: WriteContext,
  via: AssistantActor,
  args: { listId: string; recipeId: string; batches: number; seen: { planned: number; from: string; to: string } },
) {
  const body = parseBody(GroceryBatchesBodySchema, { recipeId: args.recipeId, batches: args.batches, seen: args.seen });
  const recipeId = body.recipeId.toLowerCase();
  return recordedWrite(ctx, via, {
    userLock: "key share",
    before: lockedList,
    run: (c) => setGroceryBatches(c, args.listId, body),
    record: (before, { value: after }): ChangeRecord | null => {
      const was = before.recipes.find((r) => r.recipe.id === recipeId);
      const now = after.recipes.find((r) => r.recipe.id === recipeId);
      if (!after.list || !now) return null;
      if (was && was.batches === now.batches && was.setBefore === now.setBefore) return null;
      return recordOf("grocery_list.batches_set", after.list.id, {
        entity: "grocery_list",
        change: "batches",
        recipeName: now.recipe.name,
        from: was?.batches ?? now.planBatches,
        to: now.batches,
      });
    },
  });
}

/**
 * `tick_grocery_lines`: ticks or unticks lines. Records the lines the list
 * shows otherwise after the call: a line that turned, a removed line a tick
 * brings back ticked, and a line whose tick lapsed at once on a `seen` the plan
 * has outgrown, which now asks for more.
 */
export async function recordedSetGroceryTicks(
  ctx: WriteContext,
  via: AssistantActor,
  args: { listId: string; ticked: boolean; lines: { key: string; seen?: GrocerySeen }[] },
) {
  const body = parseBody(GroceryTicksBodySchema, { ticked: args.ticked, lines: args.lines });
  return recordedWrite(ctx, via, {
    userLock: "key share",
    before: lockedList,
    run: async (c) => {
      const { outcome } = await setGroceryTicks(c, args.listId, body);
      return { outcome, value: await getGroceryList(c) };
    },
    record: (before, { value: after }): ChangeRecord | null => {
      const turned = changedLines(
        before,
        after,
        body.lines.map((l) => l.key),
      );
      if (!after.list || turned.length === 0) return null;
      return recordOf("grocery_list.ticks_set", after.list.id, {
        entity: "grocery_list",
        change: "ticks",
        ticked: body.ticked,
        lines: turned,
      });
    },
  });
}

/**
 * `remove_grocery_lines`: takes lines off the list. Records the lines the list
 * shows otherwise after the call: a line that left its aisles, and a line whose
 * removal lapsed at once on a `seen` the plan has outgrown, which now asks for more.
 */
export async function recordedRemoveGroceryLines(
  ctx: WriteContext,
  via: AssistantActor,
  args: { listId: string; lines: { key: string; seen: GrocerySeen }[] },
) {
  const body = parseBody(GroceryRemovalsBodySchema, { removed: true, lines: args.lines });
  return recordedWrite(ctx, via, {
    userLock: "key share",
    before: lockedList,
    run: (c) => setGroceryRemovals(c, args.listId, body),
    record: (before, { value: after }): ChangeRecord | null => {
      const gone = changedLines(
        before,
        after,
        body.lines.map((l) => l.key),
      );
      if (!after.list || gone.length === 0) return null;
      return recordOf("grocery_list.lines_removed", after.list.id, {
        entity: "grocery_list",
        change: "removed",
        lines: gone,
      });
    },
  });
}

/** `add_grocery_item`: an item of the person's own on the list. */
export async function recordedAddGroceryItem(
  ctx: WriteContext,
  via: AssistantActor,
  args: { listId: string; name: string; amount: string | null; aisle: GroceryAisle },
) {
  const body = parseBody(GroceryItemBodySchema, { id: randomUUID(), ...args });
  return recordedWrite(ctx, via, {
    userLock: "key share",
    before: lockedList,
    run: (c) => addGroceryItem(c, args.listId, body),
    record: (_before, { outcome, value: after }): ChangeRecord | null => {
      // A fresh id is never taken, so the service's own replay never answers here.
      const item = lineOf(after, `h:${body.id}`);
      if (outcome !== "created" || !after.list || !item) return null;
      return recordOf(
        "grocery_list.item_added",
        after.list.id,
        { entity: "grocery_list", change: "item", name: item.name, amount: item.own.amount, aisle: item.aisle },
        [body.id],
      );
    },
  });
}

/**
 * What a change made to one line, part by part. When the line was left off
 * or put back, its aisle follows from that and is not a change of its own.
 */
function lineChanges(was: GroceryLine, now: GroceryLine, leftOff: [boolean, boolean]): GroceryLineFieldChange[] {
  const changes: GroceryLineFieldChange[] = [];
  if (was.name !== now.name) changes.push({ field: "name", from: was.name, to: now.name });
  if (was.own.amount !== now.own.amount) changes.push({ field: "amount", from: was.own.amount, to: now.own.amount });
  if (leftOff[0] !== leftOff[1]) changes.push({ field: "leftOff", from: leftOff[0], to: leftOff[1] });
  else if (was.aisle !== now.aisle) changes.push({ field: "aisle", from: was.aisle, to: now.aisle });
  return changes;
}

/** `change_grocery_line`: a line's name, amount or aisle, or whether it is left off the person's lists. */
export async function recordedChangeGroceryLine(
  ctx: WriteContext,
  via: AssistantActor,
  args: {
    listId: string;
    key: string;
    name?: string | null;
    amount?: string | null;
    aisle?: GroceryAisle;
    leftOff?: boolean;
  },
) {
  const { listId, ...fields } = args;
  const body = parseBody(GroceryLineChangeBodySchema, fields);
  return recordedWrite(ctx, via, {
    userLock: "key share",
    before: lockedList,
    run: (c) => changeGroceryLine(c, listId, body),
    record: (before, { value: after }): ChangeRecord | null => {
      const was = lineOf(before, body.key);
      if (!after.list || !was) return null;
      // A line put back while it is removed leaves the list until the plan needs more of it.
      const now = lineOf(after, body.key) ?? was;
      const changes = lineChanges(was, now, [isLeftOff(before, body.key), isLeftOff(after, body.key)]);
      if (changes.length === 0) return null;
      return recordOf("grocery_list.line_changed", after.list.id, {
        entity: "grocery_list",
        change: "line",
        name: was.name,
        item: was.kind === "item",
        changes,
      });
    },
  });
}

/** What a retry answers: the list as it reads now. */
export async function replayGroceryList(ctx: ReadContext, _replay: Replay): Promise<{ list: GroceryList }> {
  return { list: await getGroceryList(ctx) };
}
