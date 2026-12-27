import type { CookEditBody, CookEditResult, CookLineBody, Figures } from "@hovimestari/types";
import { and, asc, eq, sql } from "drizzle-orm";
import { cookIngredients, cooks, entries } from "../../db/schema/index.js";
import type { Tx } from "../../db/types.js";
import { basisColumnsOf } from "../entryRows.js";
import { getCook } from "../reads/cooks.js";
import { getDays } from "../reads/days.js";
import { lockCookForEdit } from "../recipeValues.js";
import { lockUserForWrite } from "../sourceValues.js";
import type { WriteContext, WriteOutcome } from "./context.js";
import { checkCookLines, cookRefused, lineRow } from "./cooks.js";

// Changing a logged batch: its day, its servings and its lines, sent whole.
// A change to the servings or a line recomputes one serving from its lines
// and their foods as they are now, and every entry from the batch, any day
// and any state, takes it. A change of the day alone recomputes nothing.
// The recipe is never written, and no entry's state, day or amount changes.
//
// Lock order, as createCook: the user's row (key share), the recipe FOR
// SHARE, the cook FOR NO KEY UPDATE, the own foods among the lines FOR SHARE
// in id order, then every entry from the cook FOR NO KEY UPDATE in id order.
// NO KEY UPDATE, so an entry insert's key check on the cook is not blocked:
// an add from the cook and a restore wait on their own FOR SHARE of it.

type LineRow = typeof cookIngredients.$inferSelect;

/**
 * Whether a sent line is the stored line as it is, in everything a line
 * holds but its `fromLineId`. That is a hint of which recipe line it started
 * as, and a difference in it alone changes nothing: the edit sheet builds its
 * lines from the recipe as it is now, and a recipe line gone since comes back
 * as null. A hint is stored when the lines are stored for another change.
 */
function sameLine(line: CookLineBody, row: LineRow): boolean {
  const common =
    line.id.toLowerCase() === row.id &&
    (line.written?.amount ?? null) === row.writtenAmount &&
    (line.written?.unit ?? null) === row.writtenUnit &&
    line.note === row.note;
  if (!common) return false;
  if (!line.counted) return row.foodId === null && row.name === line.name;
  if (line.foodId.toLowerCase() !== row.foodId) return false;
  return "grams" in line.amount
    ? row.portionId === null && row.grams === line.amount.grams
    : row.portionId === line.amount.portionId.toLowerCase() && row.portionCount === line.amount.count;
}

/** Whether the lines sent are the stored lines, in the same order. */
const sameLines = (lines: CookLineBody[], rows: LineRow[]): boolean =>
  lines.length === rows.length && lines.every((line, i) => sameLine(line, rows[i]!));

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
 * Changes the user's logged batch `cookId` to `body`, whole, in one
 * transaction. The same batch as stored, its lines' `fromLineId` aside,
 * answers `unchanged` and writes nothing, even when a food changed since. A
 * change of the day alone writes
 * the day. Any other change checks the lines as logging does, works out one
 * serving from them and their foods now, replaces the batch's lines with the
 * ones sent, each keeping its id, and gives every entry from the batch the
 * new figures. Answers the batch and the days of its entries. On the screen's
 * path `getCook` and `getDays` are read after the commit, so with two saves
 * at once the last one wins and the answer shows what is stored then. An
 * assistant's recorded write is still open there, so it reads its own save
 * under the locks. Unknown: 404 `cook_not_found`. A line refused: its code with its
 * `line`. A serving past what an entry holds: 400 `recipe_serving_too_large`.
 * A line id another batch holds: 409 `ingredient_id_taken`.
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
      const stored = await tx
        .select()
        .from(cookIngredients)
        .where(and(eq(cookIngredients.cookId, cook.id), eq(cookIngredients.userId, ctx.userId)))
        .orderBy(asc(cookIngredients.position));
      const sameMade = body.servings === cook.servings && sameLines(body.lines, stored);
      if (sameMade && body.date === cook.date) return false;
      if (sameMade) {
        await tx.update(cooks).set({ date: body.date, updatedAt: ctx.now }).where(eq(cooks.id, cook.id));
        return true;
      }
      // A line also keeps a food the batch holds, even one hidden or retired since.
      const held = stored.flatMap((r) => (r.foodId ? [r.foodId] : []));
      const { basis, checked } = await checkCookLines(tx, ctx, cook.recipeId, body.lines, body.servings, held);
      await tx
        .update(cooks)
        .set({ date: body.date, servings: body.servings, ...basisColumnsOf(basis), updatedAt: ctx.now })
        .where(eq(cooks.id, cook.id));
      await tx.delete(cookIngredients).where(eq(cookIngredients.cookId, cook.id));
      await tx.insert(cookIngredients).values(body.lines.map((line, i) => lineRow(ctx, cook.id, line, i, checked[i]!)));
      // Every entry, not only when the batch's basis moved: one that differs from it is brought back to it.
      await rewriteEntries(tx, ctx, cook.id, basis);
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
