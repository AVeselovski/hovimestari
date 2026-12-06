import type { AddEntryBody, PlanEntriesBody, PlanEntriesResult, PlanEntry } from "@hovimestari/types";
import { entries } from "../../db/schema/index.js";
import { entriesStillThere, getDays } from "../reads/days.js";
import { lockUserForWrite } from "../sourceValues.js";
import type { WriteContext, WriteOutcome } from "./context.js";
import { newIds, refuseForeignHolders, sourceRefused, valuesFor, type EntryInsert } from "./entryValues.js";

/** The source a plan reads, as a key that sorts by kind and then id. */
const sourceKey = (plan: PlanEntry): string => {
  const id = plan.kind === "food" ? plan.foodId : plan.kind === "saved_meal" ? plan.savedMealId : plan.recipeId;
  return `${plan.kind}:${id.toLowerCase()}`;
};

/**
 * Plans up to 100 entries in one transaction, all or nothing: a fill the
 * person accepted, or the assistant's plan_entries. Each entry is planned,
 * takes the id the caller chose and its basis from its source now, as
 * `addEntry` takes it. Every source is read FOR SHARE in kind and id order
 * before any insert, so a source edit waits for the plan or the plan waits
 * for it and reads what it left. The entries then insert in request order,
 * so each takes the next position on its day. An id the user already holds
 * is skipped, and so is one they removed, so a late retry never brings back
 * what Undo took. A plan that inserted nothing answers `replayed`. An id
 * another user holds: 409 `entry_id_taken`. A source the user cannot add
 * from: its 404, or 400 for an amount or serving an entry cannot hold.
 */
export async function planEntries(
  ctx: WriteContext,
  { entries: plans }: PlanEntriesBody,
): Promise<WriteOutcome<PlanEntriesResult>> {
  const ids = plans.map((p) => p.id);
  const inserted = await ctx.db
    .transaction(async (tx) => {
      await lockUserForWrite(tx, ctx.userId);
      const fresh = await newIds(tx, ctx.userId, ids);
      const todo = plans.filter((p) => fresh.has(p.id.toLowerCase()));
      if (todo.length === 0) return 0;

      // Every source read, and held FOR SHARE, before the first insert, in kind and id order.
      const values = new Map<PlanEntry, EntryInsert>();
      for (const plan of [...todo].sort((a, b) => sourceKey(a).localeCompare(sourceKey(b)))) {
        const body: AddEntryBody = { ...plan, status: "planned" };
        values.set(plan, await valuesFor(tx, ctx, body));
      }

      // One insert per entry, in request order, so each takes the next position.
      let count = 0;
      for (const plan of todo) {
        const row = await tx
          .insert(entries)
          .values(values.get(plan)!)
          .onConflictDoNothing({ target: entries.id })
          .returning({ id: entries.id });
        count += row.length;
      }
      // A repeat of this plan in flight took them, or another user did.
      if (count < todo.length) {
        await refuseForeignHolders(
          tx,
          ctx.userId,
          todo.map((p) => p.id),
        );
      }
      return count;
    })
    .catch(sourceRefused);

  const planned = await entriesStillThere(ctx, ids);
  const outcome = inserted > 0 ? "created" : "replayed";
  return {
    value: {
      entries: planned,
      days: await getDays(
        ctx,
        plans.map((p) => p.date),
      ),
      outcome,
    },
    outcome,
  };
}
