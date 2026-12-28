import type { CookEditBody, CookEditResult, CookLineBody, Figures } from "@hovimestari/types";
import { and, asc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { cookIngredients, cooks, entries, foodPortions, removedEntries } from "../../db/schema/index.js";
import type { Tx } from "../../db/types.js";
import { appError } from "../../lib/errors.js";
import { basisColumnsOf } from "../entryRows.js";
import { cookLinePortion, getCook } from "../reads/cooks.js";
import { getDay, getDays, getEntry } from "../reads/days.js";
import { lockCookForEdit, lockCookOfEntry } from "../recipeValues.js";
import { lockUserForWrite } from "../sourceValues.js";
import type { WriteContext, WriteOutcome } from "./context.js";
import { checkCookLines, cookRefused, lineRow } from "./cooks.js";

// Changing a logged batch: its day, its servings and its lines, sent whole.
// A change to the servings or a line works out one serving from the lines
// and their foods as they are now. A change of the day alone works out
// nothing. The recipe is never written, and no entry's state, day or amount
// changes. No entry of another batch changes, ever.
//
// `updateCook`, PUT /cooks/:id, changes the batch itself, and every entry from
// it, any day and any state, takes the new figures.
//
// `updateEntryCook`, PUT /entries/:id/cook, changes the batch for one entry
// alone. When the batch feeds another entry, the entry gets a batch of its
// own holding what was sent, and the old batch, its lines and its other
// entries are not written. When the entry is the batch's only one, the batch
// is changed in place.
//
// Lock order, as createCook: the user's row (key share), the recipe FOR
// SHARE, the cook FOR NO KEY UPDATE, the own foods among the lines FOR SHARE
// in id order, then the entries written, in id order. NO KEY UPDATE, so an
// entry insert's key check on the cook is not blocked: an add from the cook
// and a restore wait on their own FOR SHARE of it. So while the cook is held,
// no entry can join it.

type CookRow = typeof cooks.$inferSelect;
type LineRow = typeof cookIngredients.$inferSelect;
/** A stored line, and the portion it counts as the user sees it now: null for grams, or for a portion removed since. */
type StoredLine = { row: LineRow; portionId: string | null };

/**
 * Whether a sent line is the stored line as it is, in everything a line
 * holds but its id and its `fromLineId`. The id is the server's to give, and
 * a body may hold the ids of a batch the entry was on before. The
 * `fromLineId` is a hint of which recipe line it started as: the edit sheet
 * builds its lines from the recipe as it is now, and a recipe line gone since
 * comes back as null. A hint is stored when the lines are stored for another
 * change. A line counted in a portion removed since can only be sent back as
 * its grams, so those are the line as it is. While the portion is there, the
 * same grams are another way to write the line.
 */
function sameLine(line: CookLineBody, { row, portionId }: StoredLine): boolean {
  const common =
    (line.written?.amount ?? null) === row.writtenAmount &&
    (line.written?.unit ?? null) === row.writtenUnit &&
    line.note === row.note;
  if (!common) return false;
  if (!line.counted) return row.foodId === null && row.name === line.name;
  if (line.foodId.toLowerCase() !== row.foodId) return false;
  return "grams" in line.amount
    ? portionId === null && row.grams === line.amount.grams
    : row.portionId === line.amount.portionId.toLowerCase() && row.portionCount === line.amount.count;
}

/** Whether the lines sent are the stored lines, in the same order. */
const sameLines = (lines: CookLineBody[], stored: StoredLine[]): boolean =>
  lines.length === stored.length && lines.every((line, i) => sameLine(line, stored[i]!));

/** A change of a held batch: its lines as stored, and what the lines sent come to, or null when only the day differs. */
interface CookChange {
  stored: LineRow[];
  made: Awaited<ReturnType<typeof checkCookLines>> | null;
}

/**
 * What `body` changes of the held batch `cook`, or null when it is the batch
 * as stored, even with a food changed since. Its lines are checked as
 * logging checks them only when they or the servings differ. A line also
 * keeps a food the batch holds, even one hidden or retired since.
 */
async function changeOf(tx: Tx, ctx: WriteContext, cook: CookRow, body: CookEditBody): Promise<CookChange | null> {
  const read: StoredLine[] = await tx
    .select({ row: cookIngredients, portionId: foodPortions.id })
    .from(cookIngredients)
    .leftJoin(foodPortions, cookLinePortion(ctx.userId))
    .where(and(eq(cookIngredients.cookId, cook.id), eq(cookIngredients.userId, ctx.userId)))
    .orderBy(asc(cookIngredients.position));
  const stored = read.map(({ row }) => row);
  if (body.servings === cook.servings && sameLines(body.lines, read)) {
    return body.date === cook.date ? null : { stored, made: null };
  }
  const held = stored.flatMap((r) => (r.foodId ? [r.foodId] : []));
  return { stored, made: await checkCookLines(tx, ctx, cook.recipeId, body.lines, body.servings, held) };
}

/** The columns of a batch `change` sets: its day, and its servings and basis when what it was made of differs. */
const changedColumns = (ctx: WriteContext, body: CookEditBody, { made }: CookChange) => ({
  date: body.date,
  ...(made ? { servings: body.servings, ...basisColumnsOf(made.basis) } : {}),
  updatedAt: ctx.now,
});

/** Writes `change` on the batch itself. A line sent with an id the batch holds keeps it, and any other gets a new one. */
async function changeInPlace(tx: Tx, ctx: WriteContext, cook: CookRow, body: CookEditBody, change: CookChange) {
  const { stored, made } = change;
  await tx
    .update(cooks)
    .set(changedColumns(ctx, body, change))
    .where(eq(cooks.id, cook.id));
  if (!made) return;
  const held = new Set(stored.map((r) => r.id));
  const lines = body.lines.map((line) => (held.has(line.id.toLowerCase()) ? line : { ...line, id: randomUUID() }));
  await tx.delete(cookIngredients).where(eq(cookIngredients.cookId, cook.id));
  await tx.insert(cookIngredients).values(lines.map((line, i) => lineRow(ctx, cook.id, line, i, made.checked[i]!)));
}

/**
 * Makes a new batch holding what was sent, and writes nothing on `cook`.
 * Every line has a new id. When only the day differs, the servings, the
 * basis and the lines are the stored ones, copied. Answers the new batch's id.
 */
async function splitOff(tx: Tx, ctx: WriteContext, cook: CookRow, body: CookEditBody, change: CookChange) {
  const { stored, made } = change;
  const id = randomUUID();
  await tx.insert(cooks).values({ ...cook, id, ...changedColumns(ctx, body, change), createdAt: ctx.now });
  const lines = made
    ? body.lines.map((line, i) => lineRow(ctx, id, { ...line, id: randomUUID() }, i, made.checked[i]!))
    : stored.map((row) => ({ ...row, id: randomUUID(), cookId: id }));
  await tx.insert(cookIngredients).values(lines);
  return id;
}

/**
 * Whether the held batch `cookId` feeds an entry besides `entryId`: another
 * entry on it, or a removed one a restore could bring back. One statement,
 * so an entry being removed or restored is seen on exactly one side. A
 * removed row counts whatever its age, as the purge counts it: a cutoff
 * would miss a restore that began just inside it.
 */
async function feedsAnother(tx: Tx, ctx: WriteContext, cookId: string, entryId: string): Promise<boolean> {
  const { rows } = await tx.execute<{ shared: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM ${entries}
                    WHERE ${entries.userId} = ${ctx.userId} AND ${entries.cookId} = ${cookId}
                      AND ${entries.id} <> ${entryId})
        OR EXISTS (SELECT 1 FROM ${removedEntries}
                    WHERE ${removedEntries.userId} = ${ctx.userId}
                      AND ${removedEntries.row}->>'cook_id' = ${cookId}::text) AS shared`);
  return rows[0]!.shared;
}

/**
 * Changes the batch of the user's entry `entryId` to `body`, whole, in one
 * transaction, and changes no other entry. The same batch as stored, its
 * lines' ids and `fromLineId`s aside, answers `unchanged` and writes nothing.
 * So does the same request sent again after the entry got a batch of its own.
 * Otherwise the batch is changed in place when it feeds this entry alone, and
 * the entry gets a batch of its own when it feeds another. The entry is
 * written last, and only while it is still on the batch that was held.
 * Removed meanwhile, it answers `entry_not_found`, and nothing is stored.
 * Answers the batch the entry is on and the entry's day, read after the
 * commit. Unknown: 404 `entry_not_found`. An entry from no batch: 400
 * `entry_kind_mismatch`. A line refused: its code with its `line`. A serving
 * past what an entry holds: 400 `recipe_serving_too_large`.
 */
export async function updateEntryCook(
  ctx: WriteContext,
  entryId: string,
  body: CookEditBody,
): Promise<WriteOutcome<CookEditResult>> {
  const changed = await ctx.db
    .transaction(async (tx) => {
      await lockUserForWrite(tx, ctx.userId);
      const cook = await lockCookOfEntry(tx, ctx, entryId);
      const change = await changeOf(tx, ctx, cook, body);
      if (!change) return false;
      const shared = await feedsAnother(tx, ctx, cook.id, entryId);
      if (!shared) await changeInPlace(tx, ctx, cook, body, change);
      const own = shared ? await splitOff(tx, ctx, cook, body, change) : cook.id;
      const written = await tx
        .update(entries)
        .set({ cookId: own, ...(change.made ? basisColumnsOf(change.made.basis) : {}), updatedAt: ctx.now })
        .where(and(eq(entries.id, entryId), eq(entries.userId, ctx.userId), eq(entries.cookId, cook.id)))
        .returning({ id: entries.id });
      if (written.length === 0) throw appError("entry_not_found", 404);
      return true;
    })
    .catch(cookRefused);
  const entry = await getEntry(ctx, entryId);
  if (!entry?.cook) throw appError("entry_not_found", 404);
  const cook = await getCook(ctx, entry.cook.id);
  const outcome = changed ? "changed" : "unchanged";
  return { value: { cook, days: [await getDay(ctx, entry.date)], outcome }, outcome };
}

/**
 * Gives every entry from the cook `basis`, locked FOR NO KEY UPDATE in id
 * order. Only the basis and `updated_at` change, and only on an entry whose
 * basis differs.
 */
async function rewriteEntries(tx: Tx, ctx: WriteContext, cookId: string, basis: Figures) {
  const locked = await tx
    .select({ id: entries.id })
    .from(entries)
    .where(and(eq(entries.userId, ctx.userId), eq(entries.cookId, cookId)))
    .orderBy(asc(entries.id))
    .for("no key update");
  if (locked.length === 0) return;
  const cols = basisColumnsOf(basis);
  await tx
    .update(entries)
    .set({ ...cols, updatedAt: ctx.now })
    .where(
      and(
        eq(entries.userId, ctx.userId),
        eq(entries.cookId, cookId),
        sql`(${entries.basisEnergyKcal}, ${entries.basisProteinG}, ${entries.basisCarbsG}, ${entries.basisFatG})
            IS DISTINCT FROM (${cols.basisEnergyKcal}::numeric, ${cols.basisProteinG}::numeric,
                              ${cols.basisCarbsG}::numeric, ${cols.basisFatG}::numeric)`,
      ),
    );
}

/**
 * Changes the user's logged batch `cookId` to `body`, whole, and gives every
 * entry from it the new figures. The same batch as stored, its lines' ids and
 * `fromLineId`s aside, answers `unchanged` and writes nothing. A change
 * of the day alone writes the day. Answers the batch and the days of its
 * entries, read after the commit on the screen's path, so with two saves at
 * once the last one wins and the answer shows what is stored then. On an
 * assistant's recorded path it is read under the locks. Unknown: 404
 * `cook_not_found`. A line refused: its code with its `line`. A serving past
 * what an entry holds: 400 `recipe_serving_too_large`.
 */
export async function updateCook(
  ctx: WriteContext,
  cookId: string,
  body: CookEditBody,
): Promise<WriteOutcome<CookEditResult>> {
  const changed = await ctx.db
    .transaction(async (tx) => {
      await lockUserForWrite(tx, ctx.userId);
      const cook = await lockCookForEdit(tx, ctx, cookId);
      const change = await changeOf(tx, ctx, cook, body);
      if (!change) return false;
      await changeInPlace(tx, ctx, cook, body, change);
      // Every entry, not only when the batch's basis moved: one that differs from it is brought back to it.
      if (change.made) await rewriteEntries(tx, ctx, cook.id, change.made.basis);
      return true;
    })
    .catch(cookRefused);
  const cook = await getCook(ctx, cookId);
  const days = await getDays(
    ctx,
    cook.entries.map((e) => e.date),
  );
  const outcome = changed ? "changed" : "unchanged";
  return { value: { cook, days, outcome }, outcome };
}
