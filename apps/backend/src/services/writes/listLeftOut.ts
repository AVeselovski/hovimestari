import { normalLeftOut, sameLeftOut, type ListLeftOutBody } from "@hovimestari/types";
import { eq } from "drizzle-orm";
import { users } from "../../db/schema/index.js";
import { appError } from "../../lib/errors.js";
import type { WriteContext, WriteOutcome } from "./context.js";

type UserRow = typeof users.$inferSelect;

/**
 * Replaces what the gap's list and every fill leave out with `body`, stored
 * normalised: kinds once each in their order, sources once each in Finnish
 * order. The user's row is held FOR NO KEY UPDATE, the lock the session and
 * targets writes take, so two saves run one after the other. The same choice
 * again writes nothing. A deleted account answers 404 `user_not_found`.
 */
export async function setListLeftOut(ctx: WriteContext, body: ListLeftOutBody): Promise<WriteOutcome<UserRow>> {
  const next = normalLeftOut(body);
  return ctx.db.transaction(async (tx) => {
    const [current] = await tx.select().from(users).where(eq(users.id, ctx.userId)).for("no key update");
    if (!current) throw appError("user_not_found", 404);
    if (sameLeftOut({ kinds: current.listLeftOutKinds, sources: current.listLeftOutSources }, next))
      return { value: current, outcome: "unchanged" };
    const [user] = await tx
      .update(users)
      .set({ listLeftOutKinds: next.kinds, listLeftOutSources: next.sources, updatedAt: ctx.now })
      .where(eq(users.id, ctx.userId))
      .returning();
    return { value: user, outcome: "changed" };
  });
}
