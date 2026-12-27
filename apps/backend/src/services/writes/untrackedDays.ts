import type { DaysUntrackedBody, DaysUntrackedResult } from "@hovimestari/types";
import { and, eq, inArray } from "drizzle-orm";
import { untrackedDays, users } from "../../db/schema/index.js";
import { appError } from "../../lib/errors.js";
import { getDays } from "../reads/days.js";
import type { WriteContext, WriteOutcome } from "./context.js";

/**
 * Marks each of `dates` untracked, or takes the mark off. A date already as
 * asked is left alone, so `changedDates` names only the ones that changed,
 * in date order, and a repeat of the write answers `unchanged`. The user's
 * row is held FOR NO KEY UPDATE, so two marks run one after the other and no
 * entry write, which takes KEY SHARE, waits. The mark belongs to the date:
 * no entry is read or written. Answers every date asked for as it is now. A
 * deleted account answers 404 `user_not_found`.
 */
export async function setDaysUntracked(
  ctx: WriteContext,
  { dates, untracked }: DaysUntrackedBody,
): Promise<WriteOutcome<DaysUntrackedResult>> {
  const asked = [...new Set(dates)];
  const changed = await ctx.db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, ctx.userId)).for("no key update");
    if (!user) throw appError("user_not_found", 404);
    if (untracked) {
      return tx
        .insert(untrackedDays)
        .values(asked.map((date) => ({ userId: ctx.userId, date })))
        .onConflictDoNothing()
        .returning({ date: untrackedDays.date });
    }
    return tx
      .delete(untrackedDays)
      .where(and(eq(untrackedDays.userId, ctx.userId), inArray(untrackedDays.date, asked)))
      .returning({ date: untrackedDays.date });
  });
  return {
    value: { changedDates: changed.map((row) => row.date).sort(), days: await getDays(ctx, asked) },
    outcome: changed.length > 0 ? "changed" : "unchanged",
  };
}
