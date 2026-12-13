import { ListLeftOutBodySchema, type GapKind, type ListLeftOut } from "@hovimestari/types";
import { parseBody } from "../../../lib/parseBody.js";
import type { ReadContext } from "../../reads/context.js";
import { storedLeftOut } from "../../reads/gap.js";
import { leftOutOf } from "../../reads/listLeftOut.js";
import { recordedWrite, type AssistantActor, type ChangeRecord, type Replay } from "../changeRecord.js";
import type { WriteContext } from "../context.js";
import { setListLeftOut } from "../listLeftOut.js";

// ---------------------------------------------------------------------------
// What the gap's list leaves out, set by an assistant through the screen's
// own `setListLeftOut` inside `recordedWrite`. The body is parsed by the
// route's schema through parseBody, so a refusal answers the route's code.
// The user's row is taken FOR NO KEY UPDATE, the lock the service takes, so
// no lock is upgraded and a screen save waits until this one commits. The
// summary is `{ entity: "list_left_out", before, after }`, the stored choice
// it replaced and the one it stored. The record names the user's id, the row
// the change is on.
// ---------------------------------------------------------------------------

/** `set_list_left_out`: the whole choice, replacing the stored one. Answers the choice as stored. */
export async function recordedSetListLeftOut(
  ctx: WriteContext,
  via: AssistantActor,
  args: { kinds: GapKind[]; sources: string[] },
) {
  const body = parseBody(ListLeftOutBodySchema, args);
  const { outcome, value } = await recordedWrite(ctx, via, {
    userLock: "no key update",
    // Read on the transaction, under the user lock, so `before` is what the save replaced.
    before: (tx, c) => storedLeftOut({ ...c, db: tx }),
    run: (c) => setListLeftOut(c, body),
    record: (before, { outcome: done, value: user }): ChangeRecord | null => {
      // The same choice again writes nothing, and the service says so.
      if (done === "unchanged") return null;
      return {
        action: "list_left_out.set",
        entityIds: [user.id],
        summary: { entity: "list_left_out", before, after: leftOutOf(user) },
      };
    },
  });
  return { outcome, value: { leftOut: leftOutOf(value) } };
}

/** The choice as it is now, as the gap's reads answer it. */
export async function replayListLeftOut(ctx: ReadContext, _replay: Replay): Promise<{ leftOut: ListLeftOut }> {
  return { leftOut: await storedLeftOut(ctx) };
}
