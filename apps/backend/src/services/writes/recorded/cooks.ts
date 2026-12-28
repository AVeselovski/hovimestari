import {
  CookAsRecipeBodySchema,
  CookBodySchema,
  CookEditBodySchema,
  type Cook,
  type CookEditBody,
  type CookEditLineDraft,
  type CookLineDraft,
  type Day,
  type Entry,
  type EntryStatus,
  type Recipe,
} from "@hovimestari/types";
import { and, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { cookIngredients, cooks, recipes } from "../../../db/schema/index.js";
import type { Tx } from "../../../db/types.js";
import { isUuid } from "../../../lib/isUuid.js";
import { parseBody } from "../../../lib/parseBody.js";
import type { ReadContext } from "../../reads/context.js";
import { getCook } from "../../reads/cooks.js";
import { getDays, getEntry } from "../../reads/days.js";
import { getRecipe } from "../../reads/recipes.js";
import { cookChanges, cookEditChanges, createdChanges } from "../../recipeChanges.js";
import { ownRecipe } from "../../recipeScope.js";
import { lockCookOfEntry } from "../../recipeValues.js";
import { goneAsNull, recordedWrite, type AssistantActor, type ChangeRecord, type Replay } from "../changeRecord.js";
import type { WriteContext } from "../context.js";
import { updateEntryCook } from "../cookEdits.js";
import { createCook, saveCookAsRecipe } from "../cooks.js";
import { lineOf } from "./entries.js";

// ---------------------------------------------------------------------------
// The cook writes an assistant makes (recipes design d.6), each through the
// service its REST route calls, inside `recordedWrite`. The app makes the
// cook's id, every line's id and every new entry's id, and the request key
// makes a retry land once. Here live the before-read of the recipe under the
// lock the service takes, the summary and the replay reader. Nothing here
// writes a row of its own (screenPath.test.ts pins it).
//
// A cook's record names the batch, what it changed from its recipe as the
// recipe was then (recipeChanges.ts), and the entries it fed. Its ids are
// the cook's, then each entry it attached or added, in date and position
// order, each saying whether the batch attached it or added it. Saving a
// cook as a recipe records `recipe.created`, with the batch it came from.
// Changing the batch of an entry records `cook.changed`: what changed from
// the batch the entry was on, and that entry alone with its figures after.
// Its ids are the cook's after the change, a new one when the entry got a
// batch of its own, then the entry's.
// ---------------------------------------------------------------------------

/** What `log_cook` takes: a batch whose lines and new entries have no id yet. */
export interface LogCookArgs {
  recipeId: string;
  date: string;
  servings: number;
  lines: CookLineDraft[];
  attach: string[];
  attachStatus: { id: string; status: EntryStatus }[];
  add: { date: string; status: EntryStatus; servings: number }[];
}

/** The person's recipe `id` as it reads now, its row held FOR SHARE as the service holds it, or null. */
async function sharedRecipe(tx: Tx, ctx: WriteContext, id: string): Promise<Recipe | null> {
  if (!isUuid(id)) return null;
  const [row] = await tx
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.id, id), ownRecipe(ctx.userId)))
    .for("share");
  return row ? getRecipe({ ...ctx, db: tx }, row.id) : null;
}

/** The batch `id` the person saves as a recipe: its recipe's name and the day it was made, its row held FOR SHARE as the service holds it, or null. */
async function sharedCook(tx: Tx, ctx: WriteContext, id: string): Promise<{ recipeName: string; date: string } | null> {
  if (!isUuid(id)) return null;
  const [row] = await tx
    .select({ recipeName: recipes.name, date: cooks.date })
    .from(cooks)
    .innerJoin(recipes, eq(recipes.id, cooks.recipeId))
    .where(and(eq(cooks.id, id), eq(cooks.userId, ctx.userId)))
    .for("share", { of: cooks });
  return row ?? null;
}

export async function recordedLogCook(ctx: WriteContext, via: AssistantActor, args: LogCookArgs) {
  // Through parseBody, so a refusal of the body answers its own code as the route does.
  const body = parseBody(CookBodySchema, {
    ...args,
    id: randomUUID(),
    lines: args.lines.map((line) => ({ ...line, id: randomUUID() })),
    add: args.add.map((add) => ({ ...add, id: randomUUID() })),
  });
  return recordedWrite(ctx, via, {
    userLock: "key share",
    before: (tx, c) => sharedRecipe(tx, c, body.recipeId),
    run: (tx) => createCook(tx, body),
    record: (recipe, { outcome, value }): ChangeRecord | null => {
      // A fresh id is never taken, so the service's own replay never answers here.
      if (!recipe || outcome !== "created") return null;
      const attached = new Set(body.attach.map((id) => id.toLowerCase()));
      return {
        action: "cook.logged",
        entityIds: [value.cook.id, ...value.entries.map((e) => e.id)],
        summary: {
          entity: "cook",
          recipeName: recipe.name,
          date: value.cook.date,
          servings: value.cook.servings,
          ...cookChanges(recipe, value.cook),
          entries: value.entries.map((e) => ({ ...lineOf(e), attached: attached.has(e.id) })),
        },
      };
    },
  });
}

/** What `update_cook` takes: the entry's batch whole, a line with no id being new. */
export interface UpdateCookArgs {
  date: string;
  servings: number;
  lines: CookEditLineDraft[];
}

/**
 * The recipe line each line of `lines` sent by id with no `fromLineId`
 * started as, by the line's id, from any of the user's batches of the same
 * recipe: a client may hold the ids of the batch the entry was on before.
 * The entry's own batch, `cook`, comes first. A recipe line is named once,
 * so one a line sent, or one already taken, is not given again.
 */
async function storedHints(tx: Tx, ctx: WriteContext, lines: CookEditLineDraft[], cook: Cook) {
  const ids = lines.flatMap((l) => (l.id && l.fromLineId === undefined ? [l.id] : []));
  const hints = new Map<string, string>();
  if (ids.length === 0) return hints;
  const rows = await tx
    .select({ id: cookIngredients.id, cookId: cookIngredients.cookId, fromLineId: cookIngredients.fromLineId })
    .from(cookIngredients)
    .innerJoin(cooks, eq(cooks.id, cookIngredients.cookId))
    .where(
      and(eq(cookIngredients.userId, ctx.userId), eq(cooks.recipeId, cook.recipe.id), inArray(cookIngredients.id, ids)),
    );
  const taken = new Set(lines.flatMap((l) => (l.fromLineId ? [l.fromLineId.toLowerCase()] : [])));
  const own = rows.filter((r) => r.cookId === cook.id);
  for (const { id, fromLineId } of [...own, ...rows.filter((r) => r.cookId !== cook.id)]) {
    if (!fromLineId || taken.has(fromLineId)) continue;
    taken.add(fromLineId);
    hints.set(id, fromLineId);
  }
  return hints;
}

/**
 * The edit body: a line with no id gets one, and a line sent with no
 * `fromLineId` keeps the one stored on the line its id names
 * (`storedHints`), so a batch sent back without its hints keeps them. A new
 * line has none.
 */
async function editBody(tx: Tx, ctx: WriteContext, args: UpdateCookArgs, cook: Cook): Promise<CookEditBody> {
  const hints = await storedHints(tx, ctx, args.lines, cook);
  return parseBody(CookEditBodySchema, {
    ...args,
    lines: args.lines.map((line) => ({
      ...line,
      id: line.id ?? randomUUID(),
      fromLineId: line.fromLineId === undefined ? (hints.get(line.id?.toLowerCase() ?? "") ?? null) : line.fromLineId,
    })),
  });
}

export async function recordedUpdateCook(
  ctx: WriteContext,
  via: AssistantActor,
  entryId: string,
  args: UpdateCookArgs,
) {
  return recordedWrite(ctx, via, {
    userLock: "key share",
    // The service's own locks, in its order, so the batch read is the one it changes or splits.
    before: async (tx, c) => {
      const cook = await getCook({ ...c, db: tx }, (await lockCookOfEntry(tx, c, entryId)).id);
      return { cook, body: await editBody(tx, c, args, cook) };
    },
    run: (tx, { body }) => updateEntryCook(tx, entryId, body),
    record: ({ cook: before, body }, { outcome, value }): ChangeRecord | null => {
      if (outcome !== "changed") return null;
      const sentIds = body.lines.map((l) => l.id.toLowerCase());
      const entries = value.cook.entries.filter((e) => e.id === entryId.toLowerCase());
      return {
        action: "cook.changed",
        entityIds: [value.cook.id, ...entries.map((e) => e.id)],
        summary: {
          entity: "cook_change",
          recipeName: value.cook.recipe.name,
          date: value.cook.date,
          changes: cookEditChanges(before, value.cook, sentIds),
          entries: entries.map(lineOf),
        },
      };
    },
  });
}

export async function recordedSaveCookAsRecipe(ctx: WriteContext, via: AssistantActor, cookId: string, name: string) {
  const body = parseBody(CookAsRecipeBodySchema, { id: randomUUID(), name });
  return recordedWrite(ctx, via, {
    userLock: "key share",
    before: (tx, c) => sharedCook(tx, c, cookId),
    run: (tx) => saveCookAsRecipe(tx, cookId, body),
    record: (cook, { outcome, value }): ChangeRecord | null => {
      if (outcome !== "created") return null;
      return {
        action: "recipe.created",
        entityIds: [value.id],
        summary: {
          entity: "recipe",
          name: value.name,
          changes: createdChanges(value),
          ...(cook ? { fromCook: cook } : {}),
        },
      };
    },
  });
}

/**
 * The cook the record names as it is now, or null when it is gone, the
 * entries it fed that are still there, and their days now, with the
 * recorded days of the ones gone.
 */
export async function replayCook(
  ctx: ReadContext,
  replay: Replay,
): Promise<{ cook: Cook | null; entries: Entry[]; days: Day[] }> {
  const [cookId, ...entryIds] = replay.entityIds;
  const cook = await goneAsNull("cook_not_found", getCook(ctx, cookId!));
  const found = await Promise.all(entryIds.map((id) => getEntry(ctx, id)));
  const entries = found.filter((e): e is Entry => e !== null);
  const { summary } = replay;
  const recorded =
    summary.entity === "cook" || summary.entity === "cook_change" ? summary.entries.map((e) => e.date) : [];
  return { cook, entries, days: await getDays(ctx, [...entries.map((e) => e.date), ...recorded]) };
}

/**
 * What a repeated `update_cook` call answers, as it is now: the batch the
 * recorded entry is on, which may be another one than after the call, then
 * the entry's day and the day recorded with it, one day when it has not
 * moved. With the entry gone, the batch is the recorded one, or null when
 * that is gone too, and the day is the recorded one.
 */
export async function replayUpdateCook(ctx: ReadContext, replay: Replay): Promise<{ cook: Cook | null; days: Day[] }> {
  const { cook, entries, days } = await replayCook(ctx, replay);
  const now = entries.find((e) => e.cook !== null)?.cook;
  const moved = now && now.id !== cook?.id;
  return { cook: moved ? await goneAsNull("cook_not_found", getCook(ctx, now.id)) : cook, days };
}
