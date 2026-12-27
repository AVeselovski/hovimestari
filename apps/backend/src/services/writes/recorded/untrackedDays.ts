import { DaysUntrackedBodySchema, type DaysUntrackedBody, type DaysUntrackedResult } from "@hovimestari/types";
import { parseBody } from "../../../lib/parseBody.js";
import type { ReadContext } from "../../reads/context.js";
import { getDays } from "../../reads/days.js";
import { recordedWrite, type AssistantActor, type ChangeRecord, type Replay } from "../changeRecord.js";
import type { WriteContext } from "../context.js";
import { setDaysUntracked } from "../untrackedDays.js";

// ---------------------------------------------------------------------------
// Days marked untracked by an assistant, through the screen's own
// `setDaysUntracked` inside `recordedWrite`. The body is parsed by the
// route's schema through parseBody, so a refusal answers the route's code.
// The user's row is taken FOR NO KEY UPDATE, the lock the service takes, so
// no lock is upgraded. The summary is `{ entity: "days", untracked, dates }`,
// the dates whose mark changed and what it was set to. A mark has no id of
// its own, so the record names the user's, the row the marks hang on.
// ---------------------------------------------------------------------------

/** `set_days_untracked`: marks the dates, or takes the mark off. Answers the dates that changed and every day asked for. */
export async function recordedSetDaysUntracked(ctx: WriteContext, via: AssistantActor, args: DaysUntrackedBody) {
  const body = parseBody(DaysUntrackedBodySchema, args);
  return recordedWrite(ctx, via, {
    userLock: "no key update",
    // What changed is what the write itself answers, so nothing is read before it.
    before: async () => null,
    run: (c) => setDaysUntracked(c, body),
    record: (_before, { value: { changedDates } }): ChangeRecord | null => {
      if (changedDates.length === 0) return null;
      return {
        action: "days.untracked_set",
        entityIds: [ctx.userId],
        summary: { entity: "days", untracked: body.untracked, dates: changedDates },
      };
    },
  });
}

/** The dates the change recorded, and those days as they are now. */
export async function replayDaysUntracked(ctx: ReadContext, replay: Replay): Promise<DaysUntrackedResult> {
  if (replay.summary.entity !== "days") throw new Error(`A ${replay.action} record without a days summary.`);
  const { dates } = replay.summary;
  return { changedDates: dates, days: await getDays(ctx, dates) };
}
