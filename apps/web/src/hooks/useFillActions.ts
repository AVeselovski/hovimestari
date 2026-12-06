"use client";

import type { ToastApi } from "@/components/ui/Toast";
import { planEntries } from "@/lib/api/entries";
import { afterPlanUnconfirmed } from "@/lib/invalidation";
import type { QueryClient } from "@tanstack/react-query";
import type { useTranslations } from "next-intl";
import { useCallback, useMemo } from "react";
import {
  finishBatch,
  removeSent,
  unconfirmed,
  type ApplyDays,
  type CountedSend,
  type PlanDone,
  type PlanRequest,
  type SentCopy,
  type UndoOptions,
} from "./entryActions";

// ---------------------------------------------------------------------------
// A fill's Add to plan, composed into `useEntryActions` as the copy is: every
// item of the proposal on screen planned on its day in one request, and one
// Undo for all of it.
//
// - The ids come from the fill sheet, one per item, made when the item
//   arrived in a proposal or was swapped in, and kept while it stays. A press
//   again after no answer carries the same ids, so the server adds what did
//   not land and answers the rest as replayed. A retry never doubles an entry.
// - The answered days go into the cache (`afterEntryWrite`), so the Day tab
//   and the week show the entries with no read.
// - Once the send succeeds, the ids the sheet sent earlier in this open and
//   not in this send (`stale`: an item removed, swapped or replaced by a
//   different proposal after a send that could not confirm) are removed in
//   one request, before the toast. So an earlier send that landed leaves
//   nothing behind. When that cleanup fails, the plan still succeeded and says
//   so, and those days are read again.
// - Undo removes every id this open sent, the stale ones included, through
//   `POST /entries/remove`, the request every removal of several entries
//   takes. Ids already gone are skipped by the server. It does not wait while
//   the app asks for today.
// - A send that could not confirm reads the proposal's days again at once
//   (`afterPlanUnconfirmed`), so whatever landed shows. That read also
//   refreshes "From your library", which the copy's `readDaysAgain` leaves
//   alone: a fill adds planned entries on the days the list ranks for, and a
//   copy's days are often not the day on screen.
// - The toast waits for `announce`, which the sheet calls once it has slid
//   out, so it never shows under the closing sheet.
// ---------------------------------------------------------------------------

type ToastT = ReturnType<typeof useTranslations<"toast">>;

/** What the fill borrows from `useEntryActions`. */
export interface FillDeps {
  client: QueryClient;
  toast: ToastApi;
  t: ToastT;
  /** Throws `OfflineError` while known offline, false (send nothing) while holding. */
  ready: () => boolean;
  counted: CountedSend;
  apply: ApplyDays;
  undo: (send: () => Promise<void>, options?: UndoOptions) => void;
}

export interface FillActions {
  plan: (request: PlanRequest) => Promise<PlanDone | "held">;
}

export function useFillActions({ client, toast, t, ready, counted, apply, undo }: FillDeps): FillActions {
  const removeIds = useCallback(
    (ids: readonly SentCopy[]): Promise<void> => removeSent(counted, apply, ids),
    [apply, counted],
  );

  const plan = useCallback(
    async ({ entries, stale, sent }: PlanRequest): Promise<PlanDone | "held"> => {
      if (!ready()) return "held";
      const readAgain = (dates: readonly string[]): void => void afterPlanUnconfirmed(client, dates).catch(() => {});
      const dates = [...new Set(entries.map((e) => e.date))];
      try {
        await counted(dates, async (zone) => {
          const res = await planEntries({ entries: [...entries] });
          await apply(res.days, zone);
        });
      } catch (err) {
        // It may all have landed: its days show what is true now.
        if (unconfirmed(err)) readAgain(dates);
        throw err;
      }
      return finishBatch({
        stale,
        sent,
        message: t("filled", { count: entries.length }),
        undoLabel: t("undo"),
        remove: removeIds,
        readAgain,
        toast,
        undo,
      });
    },
    [apply, client, counted, ready, removeIds, t, toast, undo],
  );

  return useMemo(() => ({ plan }), [plan]);
}
